// Session-protected file delivery from Cloudflare R2.
import { guard, HttpError } from '../../_lib/http.js';
import { INLINE, downloadName, contentDisposition, parseByteRange } from '../../_lib/files.js';

function missingFile() {
  throw new HttpError(404, 'not found');
}

function rangeNotSatisfiable(size) {
  return new Response(null, {
    status: 416,
    headers: {
      'accept-ranges': 'bytes',
      'cache-control': 'private, no-store',
      'content-range': `bytes */${size}`,
      'content-length': '0',
      'content-security-policy': "default-src 'none'; sandbox",
      'x-content-type-options': 'nosniff',
    },
  });
}

function isInvalidR2Range(error) {
  return error instanceof Error && error.message.endsWith('(10039)');
}

async function headObject(bucket, key) {
  try {
    return await bucket.head(key);
  } catch {
    throw new HttpError(500, 'file unavailable');
  }
}

export const onRequestGet = guard(async ({ request, env, params }) => {
  const match = /^([a-z0-9]{8,16})\.([a-z0-9]{1,8})$/.exec(params.name);
  if (!match) missingFile();

  const bucket = env?.BUCKET;
  if (!bucket || typeof bucket.get !== 'function' || typeof bucket.head !== 'function') {
    throw new HttpError(503, 'file storage unavailable');
  }

  const key = 'files/' + match[0];
  const query = new URL(request.url).searchParams;
  // Follow Cloudflare's documented conservative behavior: If-Range suppresses
  // the Range request until validator-aware conditional range handling is added.
  const useRange = request.headers.has('range') && !request.headers.has('if-range');

  let object;
  let requestedRange = null;

  if (useRange) {
    // R2's Headers-based parser returns the full object for malformed and
    // multi-range headers. Validate a single byte range first, then pass the
    // normalized R2Range so the object body is streamed from R2, not sliced here.
    const head = await headObject(bucket, key);
    if (!head) missingFile();

    requestedRange = parseByteRange(request.headers.get('range'), head.size);
    if (!requestedRange) return rangeNotSatisfiable(head.size);

    try {
      object = await bucket.get(key, { range: requestedRange });
    } catch (error) {
      if (isInvalidR2Range(error)) {
        const current = await headObject(bucket, key);
        if (!current) missingFile();
        return rangeNotSatisfiable(current.size);
      }
      throw new HttpError(500, 'file unavailable');
    }
  } else {
    try {
      object = await bucket.get(key);
    } catch {
      throw new HttpError(500, 'file unavailable');
    }
  }

  if (!object) missingFile();
  if (!object.body || !Number.isSafeInteger(object.size) || object.size < 0) {
    throw new HttpError(500, 'file unavailable');
  }

  const mime = INLINE[match[2]];
  const inline = !!mime && query.get('dl') !== '1';
  const headers = new Headers({
    'content-type': inline ? mime : 'application/octet-stream',
    'content-disposition': contentDisposition(
      inline ? 'inline' : 'attachment',
      downloadName(query.get('name'), match[0]),
    ),
    'cache-control': 'private, max-age=3600',
    'accept-ranges': 'bytes',
    'x-content-type-options': 'nosniff',
    'content-security-policy': inline
      ? "default-src 'none'; frame-ancestors 'self'"
      : "default-src 'none'; sandbox",
  });

  if (object.httpEtag) headers.set('etag', object.httpEtag);

  if (requestedRange) {
    // R2ObjectBody.range reports the normalized range actually returned,
    // including for suffix requests. Fall back to the explicit request only
    // for runtimes that omit the optional metadata field.
    const returnedRange = object.range || requestedRange;
    const offset = returnedRange.offset;
    const length = returnedRange.length;
    if (
      !Number.isSafeInteger(offset) ||
      !Number.isSafeInteger(length) ||
      offset !== requestedRange.offset ||
      length !== requestedRange.length ||
      length <= 0 ||
      offset + length > object.size
    ) {
      throw new HttpError(500, 'file unavailable');
    }

    headers.set('content-range', `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set('content-length', String(length));
    return new Response(object.body, { status: 206, headers });
  }

  headers.set('content-length', String(object.size));
  return new Response(object.body, { headers });
});
