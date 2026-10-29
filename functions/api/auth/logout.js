import { guard, json } from '../../_lib/http.js';
import { cookie, SESSION_COOKIE } from '../../_lib/auth.js';

export const onRequestPost = guard(async () =>
  json({ ok: true }, 200, { 'set-cookie': cookie(SESSION_COOKIE, '', 0) }));
