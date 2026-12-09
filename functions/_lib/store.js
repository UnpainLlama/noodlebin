// All archive data is stored in a Cloudflare R2 bucket bound as BUCKET.
// Object layout: index.json, notes/{id}.html, files/{id}.{ext}, _staging/{random-id}.
import { HttpError } from './http.js';

const EMPTY_INDEX = '{"v":1,"nodes":[\n\n]}\n';

function bucket(env) {
  if (!env.BUCKET || typeof env.BUCKET.get !== 'function' || typeof env.BUCKET.put !== 'function') {
    throw new HttpError(503, 'R2 storage is not connected. Add an R2 bucket binding named BUCKET to this Pages project.');
  }
  return env.BUCKET;
}

export async function readRaw(env, path) {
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

// Uploads are staged in R2 and copied to their final object key on save.
export async function createBlob(body) {
  let payload;
  try {
    const raw = body instanceof ArrayBuffer ? new TextDecoder().decode(body) : String(body);
    payload = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'bad upload body');
  }
  if (payload?.encoding !== 'base64' || typeof payload.content !== 'string') {
    throw new HttpError(400, 'bad upload body');
  }
  const encoded = payload.content;
  if (!encoded || encoded.length > 34 * 1024 * 1024 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
    throw new HttpError(413, 'file is too large or invalid');
  }
  let binary;
  try { binary = atob(encoded); } catch { throw new HttpError(400, 'invalid base64 upload'); }
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const id = [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const env = createBlob.env;
  if (!env) throw new HttpError(500, 'storage unavailable');
  await bucket(env).put('_staging/' + id, bytes);
  return id;
}

// Save all new objects first, then atomically publish index.json using its R2 ETag
// as a compare-and-swap guard. Deletes happen only after the new index is visible.
export async function commit(env, { message, expectedRev, put = [], blobs = [], del = [] }) {
  void message;
  const b = bucket(env);
  const indexPut = put.find((f) => f.path === 'index.json');
  if (!indexPut || typeof expectedRev !== 'string') throw new HttpError(400, 'missing archive index');

  const current = await b.get('index.json');
  const currentText = current ? await current.text() : EMPTY_INDEX;
  if (await revOf(currentText) !== expectedRev) {
    throw new HttpError(409, 'This archive changed on another device. Reload before saving again.');
  }

  for (const f of put) {
    if (f.path !== 'index.json') await b.put(f.path, f.content);
  }
  for (const item of blobs) {
    const staged = await b.get('_staging/' + item.sha);
    if (!staged) throw new HttpError(400, 'an uploaded file expired before it was saved; upload it again');
    await b.put(item.path, staged.body);
    await b.delete('_staging/' + item.sha);
  }

  const condition = current ? { etagMatches: current.etag } : { etagDoesNotMatch: '*' };
  const published = await b.put('index.json', indexPut.content, { onlyIf: condition });
  if (!published) {
    throw new HttpError(409, 'Another device saved at the same time. Reload to get the latest archive before saving.');
  }

  if (del.length) await b.delete(del);
  return { rev: await revOf(indexPut.content) };
}
