// Protect the app and all APIs with a password-issued, signed session cookie.
import { json } from './_lib/http.js';
import { sessionOf } from './_lib/auth.js';

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self'",
  "frame-src 'self'",
  "connect-src 'self'",
  "font-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
].join('; ');

const PUBLIC_PATHS = new Set([
  '/login',
  '/login.html',
  '/app.css',
  '/js/login.js',
  '/favicon.ico',
]);
const PUBLIC_AUTH_API = new Set([
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/me',
]);

function secure(res) {
  const r = new Response(res.body, res);
  const set = (k, v) => { if (!r.headers.has(k)) r.headers.set(k, v); };
  set('content-security-policy', CSP);
  set('x-content-type-options', 'nosniff');
  set('referrer-policy', 'no-referrer');
  set('cross-origin-opener-policy', 'same-origin');
  set('cross-origin-resource-policy', 'same-origin');
  set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  set('strict-transport-security', 'max-age=31536000');
  return r;
}

function loginRedirect(request) {
  return new Response(null, {
    status: 302,
    headers: { location: new URL('/login', request.url).toString(), 'cache-control': 'no-store' },
  });
}

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const isApi = url.pathname.startsWith('/api/');

  if (isApi) {
    if (request.method !== 'GET' && request.method !== 'HEAD' && request.headers.get('origin') !== url.origin) {
      return secure(json({ error: 'bad origin' }, 403));
    }
    if (!PUBLIC_AUTH_API.has(url.pathname)) {
      let ok = false;
      try { ok = !!(await sessionOf(request, env)); }
      catch (e) { return secure(json({ error: e.message }, e.status || 500)); }
      if (!ok) return secure(json({ error: 'sign in required' }, 401));
    }
  } else if (!PUBLIC_PATHS.has(url.pathname)) {
    let ok = false;
    try { ok = !!(await sessionOf(request, env)); }
    catch (e) { return secure(json({ error: e.message }, e.status || 500)); }
    if (!ok) return secure(loginRedirect(request));
  }

  try {
    return secure(await next());
  } catch (e) {
    console.error(e);
    return secure(json({ error: 'server error' }, 500));
  }
}
