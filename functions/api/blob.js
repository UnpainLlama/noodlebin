// POST /api/blob  body: {"content":"<base64>","encoding":"base64"}  -> {sha}
// Stores an uploaded file as a git blob; /api/save later puts it in the tree. The body is forwarded untouched
// (no parsing, no base64 work here) to stay inside the free CPU limit.
import { guard, json, HttpError } from '../_lib/http.js';
import { createBlob } from '../_lib/store.js';

const MAX_BODY = 34 * 1024 * 1024; // 25 MB file as base64 + wrapper
const HEAD = '{"content":"';
const TAIL = '","encoding":"base64"}';

export const onRequestPost = guard(async ({ request, env }) => {
  const len = Number(request.headers.get('content-length')) || 0;
  if (!len) throw new HttpError(411, 'content-length required');
  if (len > MAX_BODY) throw new HttpError(413, 'file is over 25 MB');
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX_BODY) throw new HttpError(413, 'file is over 25 MB');
  const td = new TextDecoder();
  if (td.decode(buf.slice(0, HEAD.length)) !== HEAD || td.decode(buf.slice(-TAIL.length)) !== TAIL) {
    throw new HttpError(400, 'bad upload body');
  }
  return json({ sha: await createBlob(env, buf) });
});
