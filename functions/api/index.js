// GET /api/index -> index.json (tree, titles, dates, flags; no bodies) + X-Rev concurrency token
import { guard } from '../_lib/http.js';
import { readText, revOf } from '../_lib/store.js';

const EMPTY = '{"v":1,"nodes":[\n\n]}\n';

export const onRequestGet = guard(async ({ env }) => {
  const text = (await readText(env, 'index.json')) ?? EMPTY;
  return new Response(text, {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-rev': await revOf(text) },
  });
});
