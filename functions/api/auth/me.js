import { guard, json } from '../../_lib/http.js';
import { sessionOf } from '../../_lib/auth.js';

export const onRequestGet = guard(async ({ request, env }) => {
  if (!(await sessionOf(request, env))) return json({ error: 'not signed in' }, 401);
  return json({ ok: true });
});
