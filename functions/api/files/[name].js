// Session-protected file delivery from Cloudflare R2.
import { guard, HttpError } from '../../_lib/http.js';
import { readRaw } from '../../_lib/store.js';
import { INLINE, downloadName, contentDisposition } from '../../_lib/files.js';

export const onRequestGet = guard(async ({ request, env, params }) => {
  const match = /^([a-z0-9]{8,16})\.([a-z0-9]{1,8})$/.exec(params.name);
  if (!match) throw new HttpError(404, 'not found');
  const object = await readRaw(env, 'files/' + match[0]);
  if (!object) throw new HttpError(404, 'not found');

  const query = new URL(request.url).searchParams;
  const mime = INLINE[match[2]];
  const inline = !!mime && query.get('dl') !== '1';
  const headers = new Headers({
    'content-type': inline ? mime : 'application/octet-stream',
    'content-disposition': contentDisposition(inline ? 'inline' : 'attachment', downloadName(query.get('name'), match[0])),
    'cache-control': 'private, max-age=3600',
    'x-content-type-options': 'nosniff',
    'content-security-policy': inline ? "frame-ancestors 'self'" : "default-src 'none'; sandbox",
  });
  if (object.size != null) headers.set('content-length', String(object.size));
  if (object.httpEtag) headers.set('etag', object.httpEtag);
  return new Response(object.body, { headers });
});
