import { verifyRegistrationResponse } from '@simplewebauthn/server';
import { guard, json, HttpError } from '../../_lib/http.js';
import { loadCreds, saveCreds, mayEnroll, rp, takeChallenge, clearChallenge, sessionCookie, b64u } from '../../_lib/auth.js';

export const onRequestPost = guard(async ({ request, env }) => {
  const body = await request.json().catch(() => ({}));
  const creds = await loadCreds(env);
  const hadSession = await mayEnroll(request, env, body.token, creds);
  const expectedChallenge = await takeChallenge(request, env, 'reg');
  if (!expectedChallenge) throw new HttpError(400, 'Challenge expired. Start again.');

  const { rpID, origin } = rp(request);
  let v;
  try {
    v = await verifyRegistrationResponse({
      response: body.response,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
  } catch (e) {
    throw new HttpError(400, 'Passkey check failed: ' + e.message);
  }
  if (!v.verified || !v.registrationInfo) throw new HttpError(400, 'Passkey not verified.');

  const c = v.registrationInfo.credential;
  if (creds.some((x) => x.id === c.id)) throw new HttpError(409, 'This passkey is already enrolled.');
  creds.push({
    id: c.id,
    publicKey: b64u.enc(c.publicKey),
    counter: c.counter,
    transports: c.transports || [],
    label: String(body.label || '').slice(0, 40) || 'passkey',
    createdAt: new Date().toISOString(),
  });
  await saveCreds(env, creds, 'auth: add passkey');

  const res = json({ ok: true });
  res.headers.append('set-cookie', clearChallenge());
  if (!hadSession) res.headers.append('set-cookie', await sessionCookie(env)); // first enrollment signs you in
  return res;
});
