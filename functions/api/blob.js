// POST /api/blob stages an upload in the private R2 bucket until the user presses Save.
import { guard, json, HttpError } from '../_lib/http.js';
import { createBlob } from '../_lib/store.js';

const MAX_BODY = 34 * 1024 * 1024;

export const onRequestPost = guard(async ({ request, env }) => {
  const len = Number(request.headers.get('content-length')) || 0;
  if (!len) throw new HttpError(411, 'content-length required');
  if (len > MAX_BODY) throw new HttpError(413, 'file is over 25 MB');
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY) throw new HttpError(413, 'file is over 25 MB');
  return json({ sha: await createBlob(env, body) });
});
