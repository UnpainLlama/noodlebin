import { generateAuthenticationOptions } from '@simplewebauthn/server';
import { guard, json } from '../../_lib/http.js';
import { loadCreds, rp, challengeCookie } from '../../_lib/auth.js';

export const onRequestPost = guard(async ({ request, env }) => {
  const creds = await loadCreds(env);
  if (!creds.length) return json({ error: 'No passkey is enrolled yet.', setup: true }, 404);
  const { rpID } = rp(request);
  const opts = await generateAuthenticationOptions({
    rpID,
    allowCredentials: creds.map((c) => ({ id: c.id, transports: c.transports })),
    userVerification: 'required',
  });
  return json(opts, 200, { 'set-cookie': await challengeCookie(env, 'auth', opts.challenge) });
});
