// GET /api/index returns v1 archive metadata and its exact-text revision.
import { guard } from '../_lib/http.js';
import { readText, revOf } from '../_lib/store.js';
import { readD1Index } from '../_lib/d1.js';

const EMPTY = '{"v":1,"nodes":[\n\n]}\n';

export const onRequestGet = guard(async ({ env }) => {
  if (env.DB) {
    const index = await readD1Index(env);
    return new Response(index.text, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-rev': index.rev },
    });
  }

  const text = (await readText(env, 'index.json')) ?? EMPTY;
  return new Response(text, {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-rev': await revOf(text) },
  });
});
