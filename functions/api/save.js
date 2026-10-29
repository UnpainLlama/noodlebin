// POST /api/save  {rev, index, put:[{path,content}], blobs:[{path,sha}], del:[path]}
// One commit per save. Rejects with 409 if index.json changed since this client loaded it.
import { guard, json, HttpError } from '../_lib/http.js';
import { readText, revOf, commit } from '../_lib/store.js';
import { NOTE_PATH, FILE_PATH } from '../_lib/files.js';

const MAX_REQUEST = 24 * 1024 * 1024;
const MAX_NOTE = 2_000_000;
const MAX_INDEX = 3_000_000;
const EMPTY = '{"v":1,"nodes":[\n\n]}\n';

export const onRequestPost = guard(async ({ request, env }) => {
  const len = Number(request.headers.get('content-length')) || 0;
  if (len > MAX_REQUEST) throw new HttpError(413, 'save is too large');
  let b;
  try { b = await request.json(); } catch { throw new HttpError(400, 'bad json'); }

  const { rev, index } = b;
  const put = Array.isArray(b.put) ? b.put : [];
  const blobs = Array.isArray(b.blobs) ? b.blobs : [];
  const del = Array.isArray(b.del) ? b.del : [];
  if (typeof rev !== 'string' || typeof index !== 'string' || index.length > MAX_INDEX) throw new HttpError(400, 'bad save');
  if (put.length > 300 || blobs.length > 100 || del.length > 1000) throw new HttpError(400, 'too many changes in one save');

  let parsed;
  try { parsed = JSON.parse(index); } catch { throw new HttpError(400, 'index is not valid json'); }
  if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.nodes)) throw new HttpError(400, 'index has the wrong shape');

  for (const f of put) {
    if (!NOTE_PATH.test(f.path) || typeof f.content !== 'string' || f.content.length > MAX_NOTE) throw new HttpError(400, 'bad note in save');
  }
  for (const f of blobs) {
    if (!FILE_PATH.test(f.path) || !/^[0-9a-f]{40}$/.test(f.sha || '')) throw new HttpError(400, 'bad file in save');
  }
  for (const p of del) {
    if (!NOTE_PATH.test(p) && !FILE_PATH.test(p)) throw new HttpError(400, 'bad delete in save');
  }

  // Conflict check: has another device saved since this one loaded?
  const current = (await readText(env, 'index.json')) ?? EMPTY;
  if ((await revOf(current)) !== rev) {
    throw new HttpError(409, 'This archive was saved from another device. Reload the page to get it (unsaved changes here would be lost).');
  }

  await commit(env, {
    message: `save: ${put.length} note(s), ${blobs.length} file(s), ${del.length} removed`,
    put: [{ path: 'index.json', content: index }, ...put],
    blobs,
    del,
  });
  return json({ rev: await revOf(index) });
});
