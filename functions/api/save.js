// POST /api/save publishes archive metadata and note/file objects using the configured backend.
import { guard, json, HttpError } from '../_lib/http.js';
import { readText, revOf, commit } from '../_lib/store.js';
import { commitD1 } from '../_lib/d1.js';
import { NOTE_PATH, FILE_PATH } from '../_lib/files.js';

const MAX_REQUEST = 24 * 1024 * 1024;
const MAX_NOTE = 2_000_000;
const MAX_INDEX = 3_000_000;
const EMPTY = '{"v":1,"nodes":[\n\n]}\n';

export const onRequestPost = guard(async ({ request, env }) => {
  const len = Number(request.headers.get('content-length')) || 0;
  if (len > MAX_REQUEST) throw new HttpError(413, 'save is too large');
  let body;
  try { body = await request.json(); } catch { throw new HttpError(400, 'bad json'); }

  const { rev, index } = body;
  const put = Array.isArray(body.put) ? body.put : [];
  const blobs = Array.isArray(body.blobs) ? body.blobs : [];
  const del = Array.isArray(body.del) ? body.del : [];
  if (typeof rev !== 'string' || typeof index !== 'string' || index.length > MAX_INDEX) throw new HttpError(400, 'bad save');
  if (put.length > 300 || blobs.length > 100 || del.length > 1000) throw new HttpError(400, 'too many changes in one save');

  let parsed;
  try { parsed = JSON.parse(index); } catch { throw new HttpError(400, 'index is not valid json'); }
  if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.nodes)) throw new HttpError(400, 'index has the wrong shape');

  const ids = new Set();
  for (const node of parsed.nodes) {
    if (!node || typeof node.id !== 'string' || !/^[a-z0-9]{8,16}$/.test(node.id) || ids.has(node.id)) {
      throw new HttpError(400, 'archive contains an invalid or duplicate node id');
    }
    ids.add(node.id);
  }
  for (const file of put) {
    if (!NOTE_PATH.test(file.path) || typeof file.content !== 'string' || file.content.length > MAX_NOTE) throw new HttpError(400, 'bad note in save');
  }
  for (const file of blobs) {
    if (!FILE_PATH.test(file.path) || !/^[a-f0-9]{40}$/.test(file.sha || '')) throw new HttpError(400, 'bad file in save');
  }
  for (const path of del) {
    if (!NOTE_PATH.test(path) && !FILE_PATH.test(path)) throw new HttpError(400, 'bad delete in save');
  }

  if (env.DB) {
    const result = await commitD1(env, { expectedRev: rev, index: parsed, put, blobs, del });
    return json({ rev: result.rev });
  }

  const current = (await readText(env, 'index.json')) ?? EMPTY;
  if (await revOf(current) !== rev) {
    throw new HttpError(409, 'This archive was saved from another device. Reload the page to get the latest version before saving.');
  }

  const result = await commit(env, {
    expectedRev: rev,
    put: [{ path: 'index.json', content: index }, ...put],
    blobs,
    del,
  });
  return json({ rev: result.rev });
});
