// GET /api/files/{id}.{ext}[?name=original.ext][&dl=1]
// Session-checked (middleware), streamed from the data repo. Inline only for the INLINE allowlist.
import { guard, HttpError } from '../../_lib/http.js';
import { readRaw } from '../../_lib/store.js';
import { INLINE, downloadName, contentDisposition } from '../../_lib/files.js';

export const onRequestGet = guard(async ({ request, env, params }) => {
  const m = /^([a-z0-9]{8,16})\.([a-z0-9]{1,8})$/.exec(params.name);
  if (!m) throw new HttpError(404, 'not found');
  const up = await readRaw(env, `files/${m[0]}`);
  if (!up) throw new HttpError(404, 'not found');

  const q = new URL(request.url).searchParams;
  const mime = INLINE[m[2]];
  const inline = !!mime && q.get('dl') !== '1';
  const h = new Headers({
    'content-type': inline ? mime : 'application/octet-stream',
    'content-disposition': contentDisposition(inline ? 'inline' : 'attachment', downloadName(q.get('name'), m[0])),
    'cache-control': 'private, max-age=3600',
    // inline files may be framed by our own page (PDF viewer); downloads get a locked-down policy
    'content-security-policy': inline ? "frame-ancestors 'self'" : "default-src 'none'; sandbox",
  });
  const len = up.headers.get('content-length');
  if (len) h.set('content-length', len);
  return new Response(up.body, { headers: h });
});
