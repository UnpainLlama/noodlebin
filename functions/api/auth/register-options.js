import { generateRegistrationOptions } from '@simplewebauthn/server';
import { guard, json } from '../../_lib/http.js';
import { loadCreds, mayEnroll, rp, challengeCookie } from '../../_lib/auth.js';

export const onRequestPost = guard(async ({ request, env }) => {
  const body = await request.json().catch(() => ({}));
  const creds = await loadCreds(env);
  await mayEnroll(request, env, body.token, creds);
  const { rpID } = rp(request);
  const opts = await generateRegistrationOptions({
    rpName: 'noodlebin',
    rpID,
    userName: 'owner',
    userID: new TextEncoder().encode('noodlebin-owner'),
    attestationType: 'none',
    excludeCredentials: creds.map((c) => ({ id: c.id, transports: c.transports })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  return json(opts, 200, { 'set-cookie': await challengeCookie(env, 'reg', opts.challenge) });
});
