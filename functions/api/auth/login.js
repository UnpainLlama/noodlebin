import { verifyAuthenticationResponse } from '@simplewebauthn/server';
import { guard, json, HttpError } from '../../_lib/http.js';
import { loadCreds, saveCreds, rp, takeChallenge, clearChallenge, sessionCookie, b64u } from '../../_lib/auth.js';

export const onRequestPost = guard(async ({ request, env }) => {
  const body = await request.json().catch(() => ({}));
  const expectedChallenge = await takeChallenge(request, env, 'auth');
  if (!expectedChallenge) throw new HttpError(400, 'Challenge expired. Try again.');

  const creds = await loadCreds(env);
  const cred = creds.find((c) => c.id === body.response?.id);
  if (!cred) throw new HttpError(401, 'Unknown passkey.');

  const { rpID, origin } = rp(request);
  let v;
  try {
    v = await verifyAuthenticationResponse({
      response: body.response,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: { id: cred.id, publicKey: b64u.dec(cred.publicKey), counter: cred.counter, transports: cred.transports },
      requireUserVerification: true,
    });
  } catch {
    throw new HttpError(401, 'Passkey check failed.');
  }
  if (!v.verified) throw new HttpError(401, 'Passkey check failed.');

  // Synced passkeys usually keep the counter at 0; only write to the repo when it actually moves.
  const n = v.authenticationInfo.newCounter;
  if (n > cred.counter) {
    cred.counter = n;
    await saveCreds(env, creds, 'auth: update passkey counter');
  }
  const res = json({ ok: true });
  res.headers.append('set-cookie', clearChallenge());
  res.headers.append('set-cookie', await sessionCookie(env));
  return res;
});
