// POST /api/blob accepts the browser's base64 upload wrapper and stages bytes in R2.
import { guard, json, HttpError } from '../_lib/http.js';
import { createBlob } from '../_lib/store.js';

const MAX_BODY = 34 * 1024 * 1024;

export const onRequestPost = guard(async ({ request, env }) => {
  const len = Number(request.headers.get('content-length')) || 0;
  if (!len) throw new HttpError(411, 'content-length required');
  if (len > MAX_BODY) throw new HttpError(413, 'file is over 25 MB');
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX_BODY) throw new HttpError(413, 'file is over 25 MB');
  const id = await createBlobWithEnv(env, buf);
  return json({ sha: id });
});

// Keep the storage helper independent of request context.
async function createBlobWithEnv(env, body) {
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
  if (!env.BUCKET) throw new HttpError(503, 'R2 storage is not connected. Add an R2 bucket binding named BUCKET.');
  await env.BUCKET.put('_staging/' + id, bytes);
  return id;
}
