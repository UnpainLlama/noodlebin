// GET /api/notes/:id -> the note's HTML body (empty string if the note was never written)
import { guard, HttpError } from '../../_lib/http.js';
import { readText } from '../../_lib/store.js';
import { NODE_ID } from '../../_lib/files.js';

export const onRequestGet = guard(async ({ env, params }) => {
  if (!NODE_ID.test(params.id)) throw new HttpError(404, 'not found');
  const text = (await readText(env, `notes/${params.id}.html`)) ?? '';
  return new Response(text, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
});
