// Runs on every request: session gate for /api, Origin check on writes, security headers everywhere.
import { json } from './_lib/http.js';
import { sessionOf } from './_lib/auth.js';

const CSP = [
  "default-src 'none'",
  "script-src 'self'", // no inline scripts, ever
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self'",
  "frame-src 'self'", // inline PDF viewer
  "connect-src 'self'",
  "font-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
].join('; ');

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

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) {
    if (request.method !== 'GET' && request.method !== 'HEAD' && request.headers.get('origin') !== url.origin) {
      return secure(json({ error: 'bad origin' }, 403));
    }
    // /api/auth/* does its own checks (login must work without a session)
    if (!url.pathname.startsWith('/api/auth/')) {
      let ok = false;
      try { ok = !!(await sessionOf(request, env)); } catch (e) { return secure(json({ error: e.message }, e.status || 500)); }
      if (!ok) return secure(json({ error: 'sign in required' }, 401));
    }
  }
  try {
    return secure(await next());
  } catch (e) {
    console.error(e);
    return secure(json({ error: 'server error' }, 500));
  }
}
