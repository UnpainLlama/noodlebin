// D1-backed v1 archive metadata. R2 remains the body/blob store.
import { HttpError } from './http.js';
import { revOf } from './store.js';
import { FILE_PATH, NOTE_PATH, NODE_ID } from './files.js';

export const EMPTY_INDEX = '{"v":1,"nodes":[\n\n]}\n';
export const EMPTY_REV = '29fb056f6fc8bf5cca1a132503cdee70';

const LEASE_MS = 15 * 60 * 1000;
const RENEW_AFTER_MS = 60 *  1000;
const NODE_KEYS = new Set(['id', 'p', 'k', 't', 's', 'c', 'u', 'i', 'd', 'm', 'z', 'f', 'x']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function database(env) {
  if (!env.DB || typeof env.DB.prepare !== 'function' || typeof env.DB.batch !== 'function') {
    throw new HttpError(503, 'D1 metadata storage is not available. Verify the DB binding and apply the metadata migrations.');
  }
  return env.DB;
}

function statement(db, sql, values = []) {
  const prepared = db.prepare(sql);
  return values.length ? prepared.bind(...values) : prepared;
}

async function all(db, sql, values = []) {
  const result = await statement(db, sql, values).all();
  if (result?.success === false) throw new Error('D1 query failed');
  return result?.results || [];
}

async function run(db, sql, values = []) {
  const result = await statement(db, sql, values).run();
  if (result?.success === false) throw new Error('D1 statement failed');
  return result;
}

function changes(result) {
  return Number(result?.meta?.changes ?? result?.changes ?? 0);
}

function dbFailure(error, message = 'D1 metadata storage is unavailable. Verify the DB binding and apply the metadata migrations.') {
  if (error instanceof HttpError) return error;
  console.error('D1 metadata operation failed', error);
  return new HttpError(503, message);
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function rowOrder(a, b) {
  if (a.p === null && b.p !== null) return -1;
  if (a.p !== null && b.p === null) return 1;
  return compareText(a.p || '', b.p || '') || a.pos - b.pos || compareText(a.id, b.id);
}

function rowToNode(row) {
  const node = { id: row.node_id ?? row.id, p: row.parent_id ?? row.p ?? null, k: row.kind ?? row.k, t: row.title ?? row.t };
  if (Number(row.bookmark ?? row.s) === 1) node.s = 1;
  for (const key of ['c', 'u', 'i', 'd', 'm', 'z', 'f', 'x']) {
    const value = row[key];
    if (value !== null && value !== undefined) node[key] = value;
  }
  return node;
}

export function serializeIndex(nodes) {
  return '{"v":1,"nodes":[\n' + nodes.map((node) => JSON.stringify(node)).join(',\n') + '\n]}\n';
}

// Validate the complete v1 hierarchy and materialize per-parent sibling positions.
export function normalizeArchiveIndex(index) {
  if (!index || typeof index !== 'object' || Array.isArray(index) || index.v !== 1 || !Array.isArray(index.nodes)) {
    throw new HttpError(400, 'index has the wrong shape');
  }

  const nodes = [];
  const byId = new Map();
  for (const source of index.nodes) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) throw new HttpError(400, 'archive contains an invalid node');
    for (const key of Object.keys(source)) {
      if (!NODE_KEYS.has(key)) throw new HttpError(400, 'archive contains an unsupported node field');
    }
    if (typeof source.id !== 'string' || !NODE_ID.test(source.id) || byId.has(source.id)) {
      throw new HttpError(400, 'archive contains an invalid or duplicate node id');
    }
    if (!Object.prototype.hasOwnProperty.call(source, 'p') ||
        !(source.p === null || (typeof source.p === 'string' && NODE_ID.test(source.p)))) {
      throw new HttpError(400, 'archive contains an invalid parent id');
    }
    if (!['note', 'folder', 'file'].includes(source.k)) throw new HttpError(400, 'archive contains an invalid node kind');
    if (typeof source.t !== 'string') throw new HttpError(400, 'archive contains an invalid node title');

    const node = { id: source.id, p: source.p, k: source.k, t: source.t };
    if (source.s !== undefined && source.s !== null) {
      if (source.s !== 0 && source.s !== 1) throw new HttpError(400, 'archive contains an invalid bookmark flag');
      if (source.s === 1) node.s = 1;
    }
    for (const key of ['c', 'u', 'i', 'd']) {
      const value = source[key];
      if (value === undefined || value === null) continue;
      if (typeof value !== 'string' || !DATE_RE.test(value) || Number.isNaN(Date.parse(value))) {
        throw new HttpError(400, 'archive contains an invalid timestamp');
      }
      node[key] = value;
    }
    for (const key of ['m', 'f']) {
      const value = source[key];
      if (value === undefined || value === null) continue;
      if (typeof value !== 'string') throw new HttpError(400, 'archive contains invalid file metadata');
      node[key] = value;
    }
    if (source.z !== undefined && source.z !== null) {
      if (!Number.isSafeInteger(source.z) || source.z < 0) throw new HttpError(400, 'archive contains an invalid file size');
      node.z = source.z;
    }
    if (source.x !== undefined && source.x !== null) {
      if (typeof source.x !== 'string' || !/^[a-z0-9]{1,8}$/.test(source.x)) {
        throw new HttpError(400, 'archive contains an invalid file extension');
      }
      node.x = source.x;
    }
    const hasFileMetadata = ['m', 'z', 'f', 'x'].some((key) => node[key] !== undefined);
    if (node.k === 'file') {
      if (!node.x || !FILE_PATH.test('files/' + node.id + '.' + node.x)) {
        throw new HttpError(400, 'file node is missing valid file metadata');
      }
    } else if (hasFileMetadata) {
      throw new HttpError(400, 'non-file node contains file metadata');
    }

    nodes.push(node);
    byId.set(node.id, node);
  }

  for (const node of nodes) {
    if (node.p === null) continue;
    const parent = byId.get(node.p);
    if (!parent) throw new HttpError(400, 'archive contains a missing parent');
    if (parent.k === 'file') throw new HttpError(400, 'archive parent cannot be a file');
    const seen = new Set([node.id]);
    let cursor = parent;
    while (cursor) {
      if (seen.has(cursor.id)) throw new HttpError(400, 'archive contains a hierarchy cycle');
      seen.add(cursor.id);
      cursor = cursor.p === null ? null : byId.get(cursor.p);
    }
  }

  const positions = new Map();
  const rows = nodes.map((node) => {
    const group = node.p === null ? '\u0000root' : node.p;
    const pos = positions.get(group) || 0;
    positions.set(group, pos + 1);
    return {
      id: node.id, p: node.p, k: node.k, t: node.t, s: node.s || 0,
      c: node.c ?? null, u: node.u ?? null, i: node.i ?? null, d: node.d ?? null,
      m: node.m ?? null, z: node.z ?? null, f: node.f ?? null, x: node.x ?? null, pos,
    };
  });

  rows.sort(rowOrder);
  return { rows, nodes: rows.map(rowToNode), byId, originalNodeCount: nodes.length };
}

function validateSaveReferences(normalized, put, blobs, del) {
  if (!Array.isArray(put) || !Array.isArray(blobs) || !Array.isArray(del)) throw new HttpError(400, 'bad save');
  const ids = normalized.byId;
  const touched = new Set();
  const touch = (path) => {
    if (touched.has(path)) throw new HttpError(400, 'save contains duplicate object paths');
    touched.add(path);
  };

  for (const item of put) {
    if (!item || typeof item.path !== 'string' || !NOTE_PATH.test(item.path)) throw new HttpError(400, 'bad note in save');
    const id = item.path.slice(6, -5);
    if (ids.get(id)?.k !== 'note' || typeof item.content !== 'string') throw new HttpError(400, 'note write does not match a note node');
    touch(item.path);
  }
  for (const item of blobs) {
    if (!item || typeof item.path !== 'string' || !FILE_PATH.test(item.path) || !/^[a-f0-9]{40}$/.test(item.sha || '')) {
      throw new HttpError(400, 'bad file in save');
    }
    const match = item.path.match(/^files\/([a-z0-9]{8,16})\.([a-z0-9]{1,8})$/);
    const node = match && ids.get(match[1]);
    if (!node || node.k !== 'file' || node.x !== match[2]) throw new HttpError(400, 'file write does not match file metadata');
    touch(item.path);
  }
  for (const path of del) {
    if (typeof path !== 'string' || (!NOTE_PATH.test(path) && !FILE_PATH.test(path))) throw new HttpError(400, 'bad delete in save');
    const id = path.startsWith('notes/') ? path.slice(6, -5) : path.match(/^files\/([a-z0-9]{8,16})\./)[1];
    if (ids.has(id)) throw new HttpError(400, 'save cannot delete an object still referenced by the index');
    touch(path);
  }
}

async function lockState(db) {
  const rows = await all(db, 'SELECT rev, lock_token, lock_expires FROM archive_state WHERE id = 1');
  if (!rows.length) throw new HttpError(503, 'D1 metadata schema is not ready. Apply migrations/0002_archive_state.sql.');
  return rows[0];
}

async function acquireLease(db, token) {
  const now = Date.now();
  const result = await run(db,
    'UPDATE archive_state SET lock_token = ?, lock_expires = ? WHERE id = 1 AND (lock_token IS NULL OR lock_expires <= ?)',
    [token, now + LEASE_MS, now],
  );
  if (changes(result) !== 1) throw new HttpError(409, 'Another save is in progress. Reload and retry after it finishes.');
}

async function renewLease(db, token, force = false, lease = { last: 0 }) {
  const now = Date.now();
  if (!force && now - lease.last < RENEW_AFTER_MS) return;
  const result = await run(db,
    'UPDATE archive_state SET lock_expires = ? WHERE id = 1 AND lock_token = ?',
    [now + LEASE_MS, token],
  );
  if (changes(result) !== 1) throw new HttpError(409, 'The save lock expired. Reload the archive before retrying.');
  lease.last = now;
}

async function releaseLease(db, token) {
  try {
    await run(db, 'UPDATE archive_state SET lock_token = NULL, lock_expires = NULL WHERE id = 1 AND lock_token = ?', [token]);
  } catch (error) {
    console.error('D1 save lock release failed; the lease will expire', error);
  }
}

function r2Bucket(env) {
  const bucket = env.BUCKET;
  if (!bucket || typeof bucket.get !== 'function' || typeof bucket.put !== 'function' || typeof bucket.delete !== 'function') {
    throw new HttpError(503, 'R2 storage is not connected. Add the existing private BUCKET binding.');
  }
  return bucket;
}

function transactionKey(token, kind, path) {
  return '_staging/agent01/' + token + '/' + kind + '/' + path.replace(/[^a-z0-9.]/g, '_');
}

async function stageR2Writes(env, db, token, put, blobs, lease, plans) {
  if (!put.length && !blobs.length) return [];
  const bucket = r2Bucket(env);
  const stage = async (path, source) => {
    await renewLease(db, token, false, lease);
    const plan = {
      path,
      tempKey: transactionKey(token, 'new', path),
      backupKey: transactionKey(token, 'old', path),
      hadOriginal: false,
      backupReady: false,
      publishAttempted: false,
    };
    plans.push(plan);
    await bucket.put(plan.tempKey, source);
    const previous = await bucket.get(path);
    if (previous) {
      await bucket.put(plan.backupKey, previous.body);
      plan.hadOriginal = true;
      plan.backupReady = true;
    }
  };

  for (const item of put) await stage(item.path, item.content);
  for (const item of blobs) {
    await renewLease(db, token, false, lease);
    const source = await bucket.get('_staging/' + item.sha);
    if (!source) throw new HttpError(400, 'An uploaded file expired before it was saved. Upload it again.');
    await stage(item.path, source.body);
  }
  return plans;
}

async function publishR2Writes(env, db, token, plans, lease) {
  if (!plans.length) return;
  const bucket = r2Bucket(env);
  for (const plan of plans) {
    await renewLease(db, token, false, lease);
    const staged = await bucket.get(plan.tempKey);
    if (!staged) throw new HttpError(503, 'A staged save object is missing. Retry the save after checking R2 staging.');
    plan.publishAttempted = true;
    await bucket.put(plan.path, staged.body);
  }
}

async function rollbackR2Writes(env, plans) {
  const bucket = r2Bucket(env);
  for (const plan of [...plans].reverse()) {
    if (!plan.publishAttempted) continue;
    if (plan.hadOriginal) {
      if (!plan.backupReady) throw new Error('the pre-save R2 object has no verified backup');
      const backup = await bucket.get(plan.backupKey);
      if (!backup) throw new Error('the pre-save R2 backup object is missing');
      await bucket.put(plan.path, backup.body);
    } else {
      await bucket.delete(plan.path);
    }
  }
}

async function queueCleanup(db, paths) {
  const unique = [...new Set(paths.filter((path) => typeof path === 'string' && path.length))];
  if (!unique.length) return;
  await run(db,
    'INSERT OR IGNORE INTO archive_cleanup (path, created_at) SELECT value, ? FROM json_each(?)',
    [Date.now(), JSON.stringify(unique)],
  );
}

async function flushCleanup(env) {
  try {
    const db = database(env);
    const rows = await all(db, 'SELECT path FROM archive_cleanup ORDER BY created_at LIMIT 100');
    if (!rows.length || !env.BUCKET || typeof env.BUCKET.delete !== 'function') return;
    const paths = [];
    for (const row of rows) {
      const path = row.path;
      const prefix = '_staging/agent01/';
      const token = path.startsWith(prefix) ? path.slice(prefix.length).split('/')[0] : '';
      if (/^[a-f0-9]{48}$/.test(token)) {
        try {
          const recovery = await env.BUCKET.get('_staging/agent01/' + token + '/recovery.json');
          // Never auto-delete backups belonging to an unresolved save. An owner
          // can remove the manifest after reconciling the D1 state and R2 keys.
          if (recovery) continue;
        } catch (error) {
          console.error('Unable to inspect D1/R2 recovery manifest; retain cleanup object', { path, error });
          continue;
        }
      }
      paths.push(path);
    }
    if (!paths.length) return;
    await env.BUCKET.delete(paths);
    const marks = paths.map(() => '?').join(',');
    await run(db, 'DELETE FROM archive_cleanup WHERE path IN (' + marks + ')', paths);
  } catch (error) {
    console.error('D1/R2 post-commit cleanup remains queued for retry', error);
  }
}

function rowJson(rows) {
  return JSON.stringify(rows.map((row) => ({
    id: row.id, p: row.p, k: row.k, t: row.t, s: row.s,
    c: row.c, u: row.u, i: row.i, d: row.d,
    m: row.m, z: row.z, f: row.f, x: row.x, pos: row.pos,
  })));
}


function persistedRow(row) {
  return {
    id: row.id, p: row.p ?? null, k: row.k, t: row.t, s: Number(row.s || 0),
    c: row.c ?? null, u: row.u ?? null, i: row.i ?? null, d: row.d ?? null,
    m: row.m ?? null, z: row.z ?? null, f: row.f ?? null, x: row.x ?? null,
    pos: Number(row.pos),
  };
}

function storedRowsMatch(actual, expected) {
  return JSON.stringify(actual.map(persistedRow)) === rowJson(expected);
}

// D1 may commit a batch even when the worker loses the response. Resolve that
// ambiguity from a fresh state query and a complete read-back of the new rows.
async function resolveCommitOutcome(db, { expectedRev, nextRev, token, rows }) {
  const state = await statement(db,
    'SELECT rev, lock_token, lock_expires FROM archive_state WHERE id = 1',
  ).first();
  if (!state) return { kind: 'unknown', reason: 'archive_state row is unavailable' };

  if (state.rev === nextRev) {
    const actual = await all(db,
      'SELECT id,p,k,t,s,c,u,i,d,m,z,f,x,pos FROM nodes ' +
      'ORDER BY CASE WHEN p IS NULL THEN 0 ELSE 1 END, p COLLATE BINARY, pos, id COLLATE BINARY',
    );
    if (storedRowsMatch(actual, rows)) return { kind: 'committed' };
    return { kind: 'unknown', reason: 'new revision does not match persisted node rows' };
  }

  if (state.rev === expectedRev &&
      state.lock_token === token &&
      Number(state.lock_expires) > Date.now()) {
    return { kind: 'not-committed' };
  }

  return { kind: 'unknown', reason: 'revision or active lease no longer identifies this save' };
}

async function preserveRecovery(env, { token, expectedRev, nextRev, plans, reason }) {
  const key = '_staging/agent01/' + token + '/recovery.json';
  const manifest = {
    version: 1,
    status: 'commit-outcome-unknown',
    token,
    expectedRev,
    nextRev,
    reason,
    createdAt: new Date().toISOString(),
    objects: plans.map((plan) => ({
      path: plan.path,
      tempKey: plan.tempKey,
      backupKey: plan.backupKey,
      hadOriginal: plan.hadOriginal,
      backupReady: plan.backupReady,
      publishAttempted: plan.publishAttempted,
    })),
  };
  try {
    await r2Bucket(env).put(key, JSON.stringify(manifest));
  } catch (error) {
    console.error('Unable to persist D1/R2 recovery manifest; retain all staging objects', { key, error });
  }
  console.error('D1 commit outcome is unknown; R2 backups and staging objects were retained', {
    key, token, expectedRev, nextRev, reason,
    backups: plans.map((plan) => plan.backupKey),
    temporary: plans.map((plan) => plan.tempKey),
  });
}

async function commitRows(db, token, expectedRev, nextRev, rows, cleanupPaths, lease) {
  await renewLease(db, token, true, lease);
  const now = Date.now();
  const owner = 'EXISTS (SELECT 1 FROM archive_state WHERE id = 1 AND rev = ? AND lock_token = ? AND lock_expires > ?)';
  const rowInsert =
    'INSERT INTO nodes (id,p,k,t,s,c,u,i,d,m,z,f,x,pos) ' +
    "SELECT json_extract(value,'$.id'), json_extract(value,'$.p'), json_extract(value,'$.k'), json_extract(value,'$.t'), " +
    "json_extract(value,'$.s'), json_extract(value,'$.c'), json_extract(value,'$.u'), json_extract(value,'$.i'), " +
    "json_extract(value,'$.d'), json_extract(value,'$.m'), json_extract(value,'$.z'), json_extract(value,'$.f'), " +
    "json_extract(value,'$.x'), json_extract(value,'$.pos') FROM json_each(?) WHERE " + owner;
  const cleanupInsert =
    'INSERT OR IGNORE INTO archive_cleanup (path, created_at) ' +
    'SELECT value, ? FROM json_each(?) WHERE ' + owner;
  const results = await db.batch([
    statement(db, 'DELETE FROM nodes WHERE ' + owner, [expectedRev, token, now]),
    statement(db, rowInsert, [rowJson(rows), expectedRev, token, now]),
    statement(db, cleanupInsert, [now, JSON.stringify([...new Set(cleanupPaths)]), expectedRev, token, now]),
    statement(db,
      'UPDATE archive_state SET rev = ?, lock_token = NULL, lock_expires = NULL ' +
      'WHERE id = 1 AND rev = ? AND lock_token = ? AND lock_expires > ?',
      [nextRev, expectedRev, token, now],
    ),
  ]);
  if (changes(results?.[3]) !== 1) {
    throw new HttpError(409, 'The archive revision changed while saving. Reload before retrying.');
  }
}

export async function readD1Index(env) {
  try {
    const db = database(env);
    const rows = await all(db,
      'SELECT s.rev, s.lock_token, s.lock_expires, n.id AS node_id, n.p AS parent_id, n.k AS kind, n.t AS title, ' +
      'n.s AS bookmark, n.c, n.u, n.i, n.d, n.m, n.z, n.f, n.x ' +
      'FROM archive_state s LEFT JOIN nodes n ON 1 = 1 WHERE s.id = 1 ' +
      'ORDER BY CASE WHEN n.p IS NULL THEN 0 ELSE 1 END, n.p COLLATE BINARY, n.pos, n.id COLLATE BINARY',
    );
    if (!rows.length) throw new HttpError(503, 'D1 metadata schema is not ready. Apply the metadata migrations.');
    const state = rows[0];
    if (state.lock_token && Number(state.lock_expires) > Date.now()) {
      throw new HttpError(409, 'Another save is in progress. Retry the index read in a moment.');
    }
    const nodes = rows.filter((row) => row.node_id !== null).map(rowToNode);
    const text = serializeIndex(nodes);
    const rev = await revOf(text);
    if (state.rev !== rev) throw new HttpError(503, 'D1 metadata revision is inconsistent. Verify the local import and migrations.');
    await flushCleanup(env);
    return { text, rev };
  } catch (error) {
    throw dbFailure(error);
  }
}

export async function commitD1(env, { expectedRev, index, put = [], blobs = [], del = [] }) {
  const normalized = normalizeArchiveIndex(index);
  validateSaveReferences(normalized, put, blobs, del);
  if (typeof expectedRev !== 'string' || !/^[a-f0-9]{32}$/.test(expectedRev)) throw new HttpError(400, 'bad save revision');

  const nextRev = await revOf(serializeIndex(normalized.nodes));
  const db = database(env);
  const token = [...crypto.getRandomValues(new Uint8Array(24))].map((value) => value.toString(16).padStart(2, '0')).join('');
  const lease = { last: 0 };
  let locked = false;
  let keepLock = false;
  let committed = false;
  let commitStarted = false;
  const plans = [];

  try {
    await lockState(db);
    await acquireLease(db, token);
    locked = true;
    const current = await lockState(db);
    if (current.rev !== expectedRev) {
      throw new HttpError(409, 'This archive was saved from another device. Reload the page to get the latest version before saving.');
    }

    await stageR2Writes(env, db, token, put, blobs, lease, plans);
    await publishR2Writes(env, db, token, plans, lease);

    const cleanupPaths = [...del, ...blobs.map((item) => '_staging/' + item.sha)];
    for (const plan of plans) cleanupPaths.push(plan.tempKey, plan.backupKey);
    commitStarted = true;
    await commitRows(db, token, expectedRev, nextRev, normalized.rows, cleanupPaths, lease);
    committed = true;
    await flushCleanup(env);
    return { rev: nextRev };
  } catch (error) {
    const published = plans.some((plan) => plan.publishAttempted);
    if (!committed && (commitStarted || published)) {
      let outcome;
      try {
        outcome = await resolveCommitOutcome(db, {
          expectedRev, nextRev, token, rows: normalized.rows,
        });
      } catch (resolutionError) {
        outcome = {
          kind: 'unknown',
          reason: 'fresh D1 outcome read failed: ' + String(resolutionError?.message || resolutionError),
        };
      }

      if (outcome.kind === 'committed') {
        // D1 owns the new metadata revision; rolling back R2 would corrupt it.
        committed = true;
      } else if (outcome.kind === 'unknown') {
        // Do not guess. Keep backups, write a recovery manifest and retain our
        // lease if it still exists. Cleanup skips every key under this token.
        keepLock = true;
        await preserveRecovery(env, {
          token, expectedRev, nextRev, plans,
          reason: outcome.reason || 'commit outcome could not be established',
        });
        throw new HttpError(503,
          'Save outcome could not be confirmed. R2 backups were retained; do not retry until the archive has been reconciled.',
        );
      }
      // not-committed means the old revision and our active lease were observed;
      // compensation below is safe.
    }

    if (committed) {
      await flushCleanup(env);
      return { rev: nextRev };
    }

    if (published) {
      try {
        await rollbackR2Writes(env, plans);
      } catch (rollbackError) {
        keepLock = true;
        await preserveRecovery(env, {
          token, expectedRev, nextRev, plans,
          reason: 'D1 was not committed, but R2 compensation failed: ' + String(rollbackError?.message || rollbackError),
        });
        throw new HttpError(503,
          'Save failed and R2 rollback needs recovery. The archive is temporarily locked; contact the owner before retrying.',
        );
      }
    }

    if (plans.length && !keepLock) {
      const temporary = plans.flatMap((plan) => [plan.tempKey, plan.backupKey]);
      try {
        await queueCleanup(db, temporary);
        await flushCleanup(env);
      } catch (cleanupError) {
        console.error('Unable to queue uncommitted D1 save staging cleanup', cleanupError);
      }
    }
    if (error instanceof HttpError) throw error;
    throw dbFailure(error, 'D1 save failed. No metadata changes were committed; retry after checking D1 and R2.');
  } finally {
    if (locked && !keepLock) await releaseLease(db, token);
  }
}
