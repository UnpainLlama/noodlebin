// Cloudflare R2 stores note bodies and file bytes. D1, when provisioned, stores metadata only.
import { HttpError } from './http.js';

const EMPTY_INDEX = '{"v":1,"nodes":[\n\n]}\n';
const keyForStage = (id) => '_staging/' + id;

function bucket(env) {
  const b = env.BUCKET;
  if (!b || typeof b.get !== 'function' || typeof b.put !== 'function') {
    throw new HttpError(503, 'R2 storage is not connected. Add an R2 bucket binding named BUCKET in Cloudflare Pages.');
  }
  return b;
}

export async function assertMetadataReadable(env) {
  if (!env.DB) return;
  try {
    const row = await env.DB.prepare('SELECT lock_token, lock_expires FROM archive_state WHERE id = 1').first();
    if (!row) throw new Error('D1 archive_state row is missing');
    if (row.lock_token && Number(row.lock_expires) > Date.now()) {
      throw new HttpError(409, 'Another save is in progress. Retry the object read in a moment.');
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('D1 read barrier failed', error);
    throw new HttpError(503, 'D1 metadata storage is unavailable. Verify the DB binding and apply the metadata migrations.');
  }
}

export async function readRaw(env, path) {
  if (path.startsWith('notes/') || path.startsWith('files/')) await assertMetadataReadable(env);
  return bucket(env).get(path);
}

export async function readText(env, path) {
  const object = await readRaw(env, path);
  return object ? object.text() : null;
}

export async function revOf(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createBlob(env, body) {
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(body)); }
  catch { throw new HttpError(400, 'bad upload body'); }
  if (payload?.encoding !== 'base64' || typeof payload.content !== 'string') throw new HttpError(400, 'bad upload body');
  const encoded = payload.content;
  if (!encoded || encoded.length > 34 * 1024 * 1024 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
    throw new HttpError(413, 'file is too large or invalid');
  }
  let binary;
  try { binary = atob(encoded); } catch { throw new HttpError(400, 'invalid base64 upload'); }
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const id = [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, '0')).join('');
  await bucket(env).put(keyForStage(id), bytes);
  return id;
}

async function acquireLock(b) {
  const token = [...crypto.getRandomValues(new Uint8Array(24))].map((v) => v.toString(16).padStart(2, '0')).join('');
  const key = '_locks/save';
  const expires = Date.now() + 300_000;
  const value = JSON.stringify({ token, expires });
  const created = await b.put(key, value, { onlyIf: { etagDoesNotMatch: '*' } });
  if (created) return { key, token };

  const old = await b.get(key);
  if (!old) return acquireLock(b);
  let data;
  try { data = JSON.parse(await old.text()); } catch { data = { expires: 0 }; }
  if (Number(data.expires) > Date.now()) {
    throw new HttpError(409, 'Another save is in progress. Wait a moment, then retry.');
  }
  const replaced = await b.put(key, value, { onlyIf: { etagMatches: old.etag } });
  if (!replaced) throw new HttpError(409, 'Another save is starting. Wait a moment, then retry.');
  return { key, token };
}

async function releaseLock(b, lock) {
  try {
    const current = await b.get(lock.key);
    if (current && JSON.parse(await current.text()).token === lock.token) await b.delete(lock.key);
  } catch { /* An expired lock is harmless and can be reclaimed on the next save. */ }
}

// The legacy R2-only save path remains unchanged. D1-backed saves live in d1.js.
export async function commit(env, { expectedRev, put = [], blobs = [], del = [] }) {
  const b = bucket(env);
  const indexPut = put.find((f) => f.path === 'index.json');
  if (!indexPut || typeof expectedRev !== 'string') throw new HttpError(400, 'missing archive index');
  const lock = await acquireLock(b);
  try {
    const current = await b.get('index.json');
    const currentText = current ? await current.text() : EMPTY_INDEX;
    if (await revOf(currentText) !== expectedRev) {
      throw new HttpError(409, 'This archive changed on another device. Reload before saving again.');
    }

    for (const f of put) if (f.path !== 'index.json') await b.put(f.path, f.content);

    for (const item of blobs) {
      const staged = await b.get(keyForStage(item.sha));
      if (!staged) throw new HttpError(400, 'An uploaded file expired before it was saved. Upload it again.');
      await b.put(item.path, staged.body);
      await b.delete(keyForStage(item.sha));
    }

    const condition = current ? { etagMatches: current.etag } : { etagDoesNotMatch: '*' };
    const published = await b.put('index.json', indexPut.content, { onlyIf: condition });
    if (!published) throw new HttpError(409, 'Another device saved at the same time. Reload before saving again.');

    if (del.length) { try { await b.delete(del); } catch (error) { console.error('R2 cleanup failed after successful save', error); } }
    return { rev: await revOf(indexPut.content) };
  } finally {
    await releaseLock(b, lock);
  }
}
