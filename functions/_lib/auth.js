// Passkey-only auth helpers. Sessions and challenges are HMAC-signed cookies (no DB, no KV).
import { HttpError } from './http.js';
import { readText, commit } from './store.js';

const enc = new TextEncoder();
export const SESSION_COOKIE = 'nb_s';
export const CHALLENGE_COOKIE = 'nb_c';
export const SESSION_SECONDS = 14 * 24 * 3600;

export const b64u = {
  enc(buf) {
    let s = '';
    for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
    return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  },
  dec(str) {
    const s = str.replaceAll('-', '+').replaceAll('_', '/');
    const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  },
};

let keyPromise;
function key(env) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    throw new HttpError(500, 'SESSION_SECRET is missing or shorter than 32 characters');
  }
  keyPromise ??= crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return keyPromise;
}

export async function sign(env, obj) {
  const body = b64u.enc(enc.encode(JSON.stringify(obj)));
  const sig = await crypto.subtle.sign('HMAC', await key(env), enc.encode(body));
  return body + '.' + b64u.enc(sig);
}

export async function verify(env, token) {
  if (!token) return null;
  try {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const ok = await crypto.subtle.verify('HMAC', await key(env), b64u.dec(sig), enc.encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(b64u.dec(body)));
    return p.exp > Date.now() ? p : null;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return null;
  }
}

export function getCookie(request, name) {
  const m = (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(name + '='));
  return m ? m.slice(name.length + 1) : '';
}

// HttpOnly + Secure + SameSite=Strict, no Domain attribute (host-only cookie).
export const cookie = (name, value, maxAge, path = '/') =>
  `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

export async function sessionOf(request, env) {
  const p = await verify(env, getCookie(request, SESSION_COOKIE));
  return p && p.t === 's' ? p : null;
}

export async function sessionCookie(env) {
  const v = await sign(env, { t: 's', exp: Date.now() + SESSION_SECONDS * 1000 });
  return cookie(SESSION_COOKIE, v, SESSION_SECONDS);
}

export async function challengeCookie(env, type, challenge) {
  const v = await sign(env, { t: type, c: challenge, exp: Date.now() + 5 * 60 * 1000 });
  return cookie(CHALLENGE_COOKIE, v, 300, '/api/auth');
}

export const clearChallenge = () => cookie(CHALLENGE_COOKIE, '', 0, '/api/auth');

export async function takeChallenge(request, env, type) {
  const p = await verify(env, getCookie(request, CHALLENGE_COOKIE));
  return p && p.t === type ? p.c : null;
}

export async function timingEqual(a, b) {
  const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(s))))));
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

export function rp(request) {
  const u = new URL(request.url);
  return { rpID: u.hostname, origin: u.origin };
}

// Passkeys live in the data repo: auth/credentials.json
export async function loadCreds(env) {
  const t = await readText(env, 'auth/credentials.json');
  if (!t) return [];
  try {
    const a = JSON.parse(t);
    return Array.isArray(a) ? a : [];
  } catch {
    throw new HttpError(500, 'auth/credentials.json in the data repo is not valid JSON');
  }
}

export const saveCreds = (env, list, message) =>
  commit(env, { message, put: [{ path: 'auth/credentials.json', content: JSON.stringify(list, null, 1) + '\n' }] });

// First passkey: needs SETUP_TOKEN, and only while no passkey exists yet (so the token is effectively one-time).
// Additional devices: need an existing session. Lost every device? Empty auth/credentials.json in the data repo.
export async function mayEnroll(request, env, token, creds) {
  if (await sessionOf(request, env)) return true;
  if (creds.length) throw new HttpError(403, 'Sign in first, then add another passkey.');
  if (!env.SETUP_TOKEN) throw new HttpError(500, 'SETUP_TOKEN is not set');
  if (!token || !(await timingEqual(token, env.SETUP_TOKEN))) throw new HttpError(403, 'Wrong setup token.');
  return false;
}
