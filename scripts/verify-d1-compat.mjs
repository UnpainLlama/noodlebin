#!/usr/bin/env node
// Synthetic-only D1/R2 compatibility and failure-injection checks. No Cloudflare account is used.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

globalThis.crypto ??= webcrypto;

const {
  EMPTY_INDEX,
  EMPTY_REV,
  normalizeArchiveIndex,
  readD1Index,
  commitD1,
  serializeIndex
} = await import('../functions/_lib/d1.js');
const { commit: commitR2Only, revOf, readRaw, assertMetadataReadable } = await import('../functions/_lib/store.js');
const { onRequestGet: getIndex } = await import('../functions/api/index.js');

class FakeStatement {
  constructor(db, sql) { this.db = db; this.sql = sql; this.values = []; }
  bind(...values) { this.values = values; return this; }
  async first() { return this.db.first(this.sql, this.values); }
  async all() { return this.db.all(this.sql, this.values); }
  async run() { return this.db.run(this.sql, this.values); }
}

class FakeD1 {
  state = { id: 1, rev: EMPTY_REV, lock_token: null, lock_expires: null };
  nodes = [];
  cleanup = new Map();
  failBatch = false;
  throwAfterBatchCommit = false;
  failOutcomeRead = false;

  prepare(sql) { return new FakeStatement(this, sql); }
  owns(rev, token, now) {
    return this.state.rev === rev && this.state.lock_token === token && Number(this.state.lock_expires) > Number(now);
  }
  async first(sql) {
    if (this.failOutcomeRead && sql.includes('archive_state')) throw new Error('injected D1 outcome read failure');
    if (sql.includes('archive_state')) return { ...this.state };
    throw new Error('unexpected fake D1 first query: ' + sql);
  }
  async all(sql, values) {
    if (sql.startsWith('SELECT rev, lock_token, lock_expires FROM archive_state')) {
      return { success: true, results: [{ ...this.state }] };
    }
    if (sql.includes('LEFT JOIN nodes')) {
      const sorted = [...this.nodes].sort((a, b) => {
        if (a.p === null && b.p !== null) return -1;
        if (a.p !== null && b.p === null) return 1;
        return (a.p || '').localeCompare(b.p || '') || a.pos - b.pos || a.id.localeCompare(b.id);
      });
      const rows = sorted.length ? sorted : [null];
      return {
        success: true,
        results: rows.map((node) => ({
          rev: this.state.rev,
          lock_token: this.state.lock_token,
          lock_expires: this.state.lock_expires,
          node_id: node?.id ?? null,
          parent_id: node?.p ?? null,
          kind: node?.k ?? null,
          title: node?.t ?? null,
          bookmark: node?.s ?? null,
          c: node?.c ?? null,
          u: node?.u ?? null,
          i: node?.i ?? null,
          d: node?.d ?? null,
          m: node?.m ?? null,
          z: node?.z ?? null,
          f: node?.f ?? null,
          x: node?.x ?? null
        }))
      };
    }
    if (sql.startsWith('SELECT id,p,k,t,s,c,u,i,d,m,z,f,x,pos FROM nodes')) {
      const rows = [...this.nodes].sort((a, b) => {
        if (a.p === null && b.p !== null) return -1;
        if (a.p !== null && b.p === null) return 1;
        return (a.p || '').localeCompare(b.p || '') || a.pos - b.pos || a.id.localeCompare(b.id);
      });
      return { success: true, results: structuredClone(rows) };
    }
    if (sql.includes('SELECT path FROM archive_cleanup')) {
      return { success: true, results: [...this.cleanup.keys()].slice(0, 100).map((path) => ({ path })) };
    }
    throw new Error('unexpected fake D1 all query: ' + sql);
  }
  async run(sql, values) {
    let count = 0;
    if (sql.startsWith('UPDATE archive_state SET lock_token = ?, lock_expires = ?')) {
      const [token, expires, now] = values;
      if (this.state.lock_token === null || Number(this.state.lock_expires) <= Number(now)) {
        this.state.lock_token = token; this.state.lock_expires = expires; count = 1;
      }
    } else if (sql.startsWith('UPDATE archive_state SET lock_expires = ?')) {
      const [expires, token] = values;
      if (this.state.lock_token === token) { this.state.lock_expires = expires; count = 1; }
    } else if (sql.startsWith('UPDATE archive_state SET lock_token = NULL')) {
      const [token] = values;
      if (this.state.lock_token === token) {
        this.state.lock_token = null; this.state.lock_expires = null; count = 1;
      }
    } else if (sql.startsWith('INSERT OR IGNORE INTO archive_cleanup')) {
      const [createdAt, json] = values;
      for (const path of JSON.parse(json)) {
        if (!this.cleanup.has(path)) { this.cleanup.set(path, createdAt); count++; }
      }
    } else if (sql.startsWith('DELETE FROM archive_cleanup')) {
      for (const path of values) if (this.cleanup.delete(path)) count++;
    } else {
      throw new Error('unexpected fake D1 run query: ' + sql);
    }
    return { success: true, meta: { changes: count } };
  }
  async batch(statements) {
    if (this.failBatch) throw new Error('injected D1 batch failure');
    const snapshot = {
      state: { ...this.state },
      nodes: structuredClone(this.nodes),
      cleanup: new Map(this.cleanup)
    };
    let results;
    try {
      results = [];
      for (const item of statements) {
        const sql = item.sql;
        const values = item.values;
        let count = 0;
        if (sql.startsWith('DELETE FROM nodes')) {
          if (this.owns(values[0], values[1], values[2])) {
            count = this.nodes.length;
            this.nodes = [];
          }
        } else if (sql.startsWith('INSERT INTO nodes')) {
          if (this.owns(values[1], values[2], values[3])) {
            this.nodes = JSON.parse(values[0]);
            count = this.nodes.length;
          }
        } else if (sql.startsWith('INSERT OR IGNORE INTO archive_cleanup')) {
          if (this.owns(values[2], values[3], values[4])) {
            for (const path of JSON.parse(values[1])) {
              if (!this.cleanup.has(path)) { this.cleanup.set(path, values[0]); count++; }
            }
          }
        } else if (sql.startsWith('UPDATE archive_state SET rev = ?')) {
          const [nextRev, expectedRev, token, now] = values;
          if (this.owns(expectedRev, token, now)) {
            this.state.rev = nextRev;
            this.state.lock_token = null;
            this.state.lock_expires = null;
            count = 1;
          }
        } else {
          throw new Error('unexpected fake D1 batch query: ' + sql);
        }
        results.push({ success: true, meta: { changes: count } });
      }
    } catch (error) {
      this.state = snapshot.state;
      this.nodes = snapshot.nodes;
      this.cleanup = snapshot.cleanup;
      throw error;
    }
    if (this.throwAfterBatchCommit) {
      this.throwAfterBatchCommit = false;
      throw new Error('injected lost D1 batch response after commit');
    }
    return results;
  }
}

class MockR2 {
  objects = new Map();
  sequence = 0;
  failNext = new Set();
  failDeletes = false;

  async get(key) {
    if (!this.objects.has(key)) return null;
    const value = this.objects.get(key);
    return {
      etag: String(this.sequence),
      text: async () => typeof value === 'string' ? value : new TextDecoder().decode(value),
      body: new Response(value).body
    };
  }
  async put(key, value) {
    if (this.failNext.has(key)) { this.failNext.delete(key); throw new Error('injected R2 put failure'); }
    let stored = value;
    if (value instanceof ReadableStream) stored = new Uint8Array(await new Response(value).arrayBuffer());
    else if (value instanceof ArrayBuffer) stored = new Uint8Array(value);
    else if (ArrayBuffer.isView(value)) stored = new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
    this.objects.set(key, stored);
    this.sequence++;
    return { etag: String(this.sequence) };
  }
  async delete(keys) {
    if (this.failDeletes) throw new Error('injected R2 delete failure');
    for (const key of Array.isArray(keys) ? keys : [keys]) this.objects.delete(key);
  }
  text(key) {
    const value = this.objects.get(key);
    return value === undefined ? null : typeof value === 'string' ? value : new TextDecoder().decode(value);
  }
}

function rejectedStatus(error, status) { return error?.status === status; }

const fixture = JSON.parse(readFileSync(new URL('./fixtures/agent-01-roundtrip.json', import.meta.url), 'utf8'));
const normalizedFixture = normalizeArchiveIndex(fixture);
assert.equal(normalizedFixture.rows.length, 6);
assert.deepEqual(
  normalizedFixture.rows.filter((row) => row.p === 'folder0001').map((row) => row.id),
  ['note0001', 'folder0002', 'note0002']
);

assert.throws(
  () => normalizeArchiveIndex({ v: 1, nodes: [fixture.nodes[0], fixture.nodes[0]] }),
  (error) => rejectedStatus(error, 400),
);
assert.throws(
  () => normalizeArchiveIndex({ v: 1, nodes: [
    { id: 'abcdefgh', p: 'ijklmnop', k: 'folder', t: 'A' },
    { id: 'ijklmnop', p: 'abcdefgh', k: 'folder', t: 'B' }
  ] }),
  (error) => rejectedStatus(error, 400),
);
assert.throws(
  () => normalizeArchiveIndex({ v: 1, nodes: [
    { id: 'abcdefgh', p: null, k: 'file', t: 'File', x: 'jpg' },
    { id: 'ijklmnop', p: 'abcdefgh', k: 'note', t: 'Invalid child' }
  ] }),
  (error) => rejectedStatus(error, 400),
);

await assert.rejects(
  commitD1({ DB: new FakeD1(), BUCKET: new MockR2() }, {
    expectedRev: EMPTY_REV,
    index: fixture,
    blobs: [{ path: 'files/note0001.jpg', sha: 'c'.repeat(40) }]
  }),
  (error) => rejectedStatus(error, 400)
);
assert.throws(
  () => normalizeArchiveIndex({ v: 1, nodes: [
    { id: 'abcdefgh', p: 'missing01', k: 'folder', t: 'Missing parent' }
  ] }),
  (error) => rejectedStatus(error, 400),
);
assert.throws(
  () => normalizeArchiveIndex({ v: 1, nodes: [
    { id: 'abcdefgh', p: null, k: 'file', t: 'Missing extension' }
  ] }),
  (error) => rejectedStatus(error, 400),
);
// Note nodes may have children; only a file node is prohibited as a parent.
const noteParent = normalizeArchiveIndex({ v: 1, nodes: [
  { id: 'notepar01', p: null, k: 'note', t: 'Note parent' },
  { id: 'childfol1', p: 'notepar01', k: 'folder', t: 'Folder child' },
  { id: 'leafnote1', p: 'childfol1', k: 'note', t: 'Nested note' }
] });
assert.equal(noteParent.rows.find((row) => row.id === 'childfol1').p, 'notepar01');
assert.equal(noteParent.rows.find((row) => row.id === 'leafnote1').p, 'childfol1');

const db = new FakeD1();
const bucket = new MockR2();
const env = { DB: db, BUCKET: bucket };
const empty = await readD1Index(env);
assert.equal(empty.text, EMPTY_INDEX);
assert.equal(empty.rev, await revOf(empty.text));

const blobSha = 'a'.repeat(40);
await bucket.put('_staging/' + blobSha, new TextEncoder().encode('synthetic file bytes'));
const initialSave = await commitD1(env, {
  expectedRev: empty.rev,
  index: fixture,
  put: [{ path: 'notes/note0001.html', content: '<p>first version</p>' }],
  blobs: [{ path: 'files/file0001.jpg', sha: blobSha }],
  del: []
});
assert.equal(initialSave.rev, await revOf((await readD1Index(env)).text));
assert.equal(bucket.text('notes/note0001.html'), '<p>first version</p>');
assert.equal(bucket.text('files/file0001.jpg'), 'synthetic file bytes');
assert.equal(bucket.objects.has('_staging/' + blobSha), false);

// The D1 batch committed, but its response was lost. A fresh revision+rows
// read must classify it as committed and retain the newly published R2 objects.
const beforeAmbiguous = await readD1Index(env);
const ambiguousIndex = JSON.parse(beforeAmbiguous.text);
ambiguousIndex.nodes.find((node) => node.id === 'note0001').t = 'Committed after response loss';
const ambiguousSha = 'c'.repeat(40);
await bucket.put('_staging/' + ambiguousSha, new TextEncoder().encode('committed after response loss'));
db.throwAfterBatchCommit = true;
const ambiguousResult = await commitD1(env, {
  expectedRev: beforeAmbiguous.rev,
  index: ambiguousIndex,
  put: [{ path: 'notes/note0001.html', content: '<p>committed after response loss</p>' }],
  blobs: [{ path: 'files/file0001.jpg', sha: ambiguousSha }]
});
assert.equal(ambiguousResult.rev, await revOf((await readD1Index(env)).text));
assert.equal(bucket.text('notes/note0001.html'), '<p>committed after response loss</p>');
assert.equal(bucket.text('files/file0001.jpg'), 'committed after response loss');
assert.equal(bucket.objects.has('_staging/' + ambiguousSha), false);

// If a post-batch outcome read fails, do not guess or roll back. Persist the
// recovery manifest and leave each pre-save backup intact for reconciliation.
const beforeUnknown = await readD1Index(env);
const unknownIndex = JSON.parse(beforeUnknown.text);
unknownIndex.nodes.find((node) => node.id === 'note0001').t = 'Committed while outcome read failed';
db.throwAfterBatchCommit = true;
db.failOutcomeRead = true;
await assert.rejects(
  commitD1(env, {
    expectedRev: beforeUnknown.rev,
    index: unknownIndex,
    put: [{ path: 'notes/note0001.html', content: '<p>unknown outcome committed</p>' }]
  }),
  (error) => rejectedStatus(error, 503)
);
db.failOutcomeRead = false;
assert.equal(bucket.text('notes/note0001.html'), '<p>unknown outcome committed</p>');
assert.notEqual(db.state.rev, beforeUnknown.rev);
const recoveryKeys = [...bucket.objects.keys()].filter((key) => key.endsWith('/recovery.json'));
const backupKeys = [...bucket.objects.keys()].filter((key) => key.includes('/old/notes_note0001.html'));
assert.equal(recoveryKeys.length, 1);
assert.equal(backupKeys.length, 1);
assert.equal(JSON.parse(bucket.text(recoveryKeys[0])).status, 'commit-outcome-unknown');
const firstRead = await readD1Index(env);
// A later successful read must still respect the recovery manifest and retain
// the backups until an operator explicitly reconciles and clears that manifest.
assert.equal(bucket.objects.has(backupKeys[0]), true);
assert.equal(db.cleanup.has(backupKeys[0]), true);
assert.equal(bucket.objects.has(recoveryKeys[0]), true);
const roundTrip = JSON.parse(firstRead.text);
assert.equal(roundTrip.nodes.some((node) => Object.hasOwn(node, 'pos')), false);
assert.deepEqual(
  roundTrip.nodes.filter((node) => node.p === 'folder0001').map((node) => node.id),
  ['note0001', 'folder0002', 'note0002']
);
assert.equal(firstRead.rev, await revOf(firstRead.text));

await assert.rejects(
  commitD1(env, { expectedRev: empty.rev, index: fixture }),
  (error) => rejectedStatus(error, 409)
);

const revised = JSON.parse(firstRead.text);
revised.nodes.find((node) => node.id === 'note0001').t = 'Revised child';
const retrySha = 'b'.repeat(40);
await bucket.put('_staging/' + retrySha, new TextEncoder().encode('replacement file bytes'));
db.failBatch = true;
await assert.rejects(
  commitD1(env, {
    expectedRev: firstRead.rev,
    index: revised,
    put: [{ path: 'notes/note0001.html', content: '<p>second version</p>' }],
    blobs: [{ path: 'files/file0001.jpg', sha: retrySha }],
    del: []
  }),
  (error) => rejectedStatus(error, 503)
);
db.failBatch = false;
assert.equal((await readD1Index(env)).rev, firstRead.rev);
assert.equal(bucket.text('notes/note0001.html'), '<p>unknown outcome committed</p>');
assert.equal(bucket.text('files/file0001.jpg'), 'committed after response loss');
assert.equal(bucket.objects.has('_staging/' + retrySha), true);

const retried = await commitD1(env, {
  expectedRev: firstRead.rev,
  index: revised,
  put: [{ path: 'notes/note0001.html', content: '<p>second version</p>' }],
  blobs: [{ path: 'files/file0001.jpg', sha: retrySha }],
  del: []
});
assert.equal(bucket.text('notes/note0001.html'), '<p>second version</p>');
assert.equal(bucket.text('files/file0001.jpg'), 'replacement file bytes');
assert.equal(bucket.objects.has('_staging/' + retrySha), false);

const afterRetry = await readD1Index(env);
const revisedAgain = JSON.parse(afterRetry.text);
revisedAgain.nodes.find((node) => node.id === 'note0001').t = 'Third title';
bucket.failNext.add('notes/note0001.html');
await assert.rejects(
  commitD1(env, {
    expectedRev: afterRetry.rev,
    index: revisedAgain,
    put: [{ path: 'notes/note0001.html', content: '<p>must roll back</p>' }]
  }),
  (error) => rejectedStatus(error, 503)
);
assert.equal((await readD1Index(env)).rev, afterRetry.rev);
assert.equal(bucket.text('notes/note0001.html'), '<p>second version</p>');

await bucket.put('notes/rootnote1.html', 'old note object');
const beforeDelete = await readD1Index(env);
const withoutRootNote = JSON.parse(beforeDelete.text);
withoutRootNote.nodes = withoutRootNote.nodes.filter((node) => node.id !== 'rootnote1');
bucket.failDeletes = true;
const deleteCommit = await commitD1(env, {
  expectedRev: beforeDelete.rev,
  index: withoutRootNote,
  del: ['notes/rootnote1.html']
});
assert.equal(deleteCommit.rev, await revOf((await readD1Index(env)).text));
assert.equal(bucket.text('notes/rootnote1.html'), 'old note object');
assert.equal(db.cleanup.has('notes/rootnote1.html'), true);
bucket.failDeletes = false;
await readD1Index(env);
assert.equal(bucket.objects.has('notes/rootnote1.html'), false);
assert.equal(db.cleanup.has('notes/rootnote1.html'), false);

// Shared metadata read barrier: no DB binding is a no-op, an active lease is
// 409, unavailable D1/schema is 503, and an unleased binding permits reads.
await assertMetadataReadable({});
await assert.doesNotReject(assertMetadataReadable({ DB: {
  prepare: () => ({ first: async () => ({ lock_token: null, lock_expires: null }) })
} }));
const lockedDb = {
  prepare: () => ({ first: async () => ({ lock_token: 'save-token', lock_expires: Date.now() + 60_000 }) })
};
await assert.rejects(assertMetadataReadable({ DB: lockedDb }), (error) => rejectedStatus(error, 409));
await assert.rejects(readRaw({ DB: lockedDb, BUCKET: bucket }, 'notes/note0001.html'), (error) => rejectedStatus(error, 409));
const unavailableDb = {
  prepare: () => ({ first: async () => { throw new Error('D1 offline'); } })
};
await assert.rejects(assertMetadataReadable({ DB: unavailableDb }), (error) => rejectedStatus(error, 503));

// No DB binding retains the legacy R2 index.json implementation and exact X-Rev.
const legacyBucket = new MockR2();
const legacyIndex = '{"v":1,"nodes":[{"id":"legacy01","p":null,"k":"note","t":"Legacy"}]}\n';
await commitR2Only({ BUCKET: legacyBucket }, {
  expectedRev: await revOf(EMPTY_INDEX),
  put: [{ path: 'index.json', content: legacyIndex }]
});
const legacyResponse = await getIndex({ env: { BUCKET: legacyBucket } });
assert.equal(legacyResponse.status, 200);
assert.equal(await legacyResponse.text(), legacyIndex);
assert.equal(legacyResponse.headers.get('x-rev'), await revOf(legacyIndex));

console.log('PASS: D1 serialization/revision, sibling order, stale 409, duplicate/missing/cycle/file validation, note-parent compatibility, committed and unknown lost-response outcomes, R2 compensation, staged retry, cleanup retry, shared read barrier, and R2-only fallback.');
