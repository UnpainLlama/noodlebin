// Signed, host-only sessions issued after the server validates the app password.
import { HttpError } from './http.js';

const enc = new TextEncoder();
export const SESSION_COOKIE = 'nb_pw';
export const SESSION_SECONDS = 14 * 24 * 3600;

const b64u = {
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
  keyPromise ??= crypto.subtle.importKey(
    'raw',
    enc.encode(env.SESSION_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
  return keyPromise;
}

async function sign(env, obj) {
  const body = b64u.enc(enc.encode(JSON.stringify(obj)));
  const sig = await crypto.subtle.sign('HMAC', await key(env), enc.encode(body));
  return body + '.' + b64u.enc(sig);
}

async function verify(env, token) {
  if (!token) return null;
  try {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const valid = await crypto.subtle.verify('HMAC', await key(env), b64u.dec(sig), enc.encode(body));
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64u.dec(body)));
    return payload.exp > Date.now() && payload.t === 's' ? payload : null;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return null;
  }
}

function getCookie(request, name) {
  const item = (request.headers.get('cookie') || '').split(/;\\s*/).find((c) => c.startsWith(name + '='));
  return item ? item.slice(name.length + 1) : '';
}

// HttpOnly, Secure, SameSite=Strict, and host-only (no Domain attribute).
export const cookie = (name, value, maxAge) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

export async function sessionOf(request, env) {
  return verify(env, getCookie(request, SESSION_COOKIE));
}

export async function sessionCookie(env) {
  const value = await sign(env, { t: 's', exp: Date.now() + SESSION_SECONDS * 1000 });
  return cookie(SESSION_COOKIE, value, SESSION_SECONDS);
}

export const clearSessionCookie = () => cookie(SESSION_COOKIE, '', 0);

// Compare fixed-size digests so password length/content does not change the comparison loop.
export async function timingEqual(a, b) {
  const [x, y] = await Promise.all(
    [a, b].map(async (value) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(value))))),
  );
  let difference = 0;
  for (let i = 0; i < x.length; i++) difference |= x[i] ^ y[i];
  return difference === 0;
}
