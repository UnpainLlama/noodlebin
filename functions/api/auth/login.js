// POST /api/auth/login { password } -> signed HttpOnly session cookie.
import { guard, json, HttpError } from '../../_lib/http.js';
import { sessionCookie, timingEqual } from '../../_lib/auth.js';

export const onRequestPost = guard(async ({ request, env }) => {
  if (!env.APP_PASSWORD) throw new HttpError(500, 'APP_PASSWORD is not configured in the deployment secrets');

  const length = Number(request.headers.get('content-length')) || 0;
  if (length > 4096) throw new HttpError(413, 'request is too large');

  let body;
  try { body = await request.json(); }
  catch { throw new HttpError(400, 'invalid request'); }

  const password = typeof body?.password === 'string' ? body.password : '';
  if (!password || password.length > 256) throw new HttpError(400, 'enter your password');
  if (!(await timingEqual(password, env.APP_PASSWORD))) throw new HttpError(401, 'incorrect password');

  return json({ ok: true }, 200, { 'set-cookie': await sessionCookie(env) });
});
