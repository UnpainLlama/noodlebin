// Session-protected file delivery from Cloudflare R2.
import { guard, HttpError } from '../../_lib/http.js';
import { INLINE, downloadName, contentDisposition, isSingleByteRange, parseByteRange } from '../../_lib/files.js';

function missingFile() {
  throw new HttpError(404, 'not found');
}

function rangeNotSatisfiable(size) {
  return new Response(null, {
    status: 416,
    headers: {
      'accept-ranges': 'bytes',
      'cache-control': 'private, no-store',
      'content-range': 'bytes */' + size,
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
  const rangeRequested = request.headers.has('range') && !request.headers.has('if-range');
  const rangeHeader = request.headers.get('range');

  let object;

  if (rangeRequested) {
    // R2's Headers-based parser treats malformed and multi-range input as a
    // full-object read. Reject those forms before passing headers to R2.
    if (!isSingleByteRange(rangeHeader)) {
      const head = await headObject(bucket, key);
      if (!head) missingFile();
      return rangeNotSatisfiable(head.size);
    }

    // Let R2 normalize open-ended and suffix ranges against the same object
    // version it streams. This avoids a separate HEAD/GET size race.
    try {
      object = await bucket.get(key, { range: request.headers });
    } catch (error) {
      if (isInvalidR2Range(error)) {
        const head = await headObject(bucket, key);
        if (!head) missingFile();
        return rangeNotSatisfiable(head.size);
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

  if (rangeRequested) {
    const expectedRange = parseByteRange(rangeHeader, object.size);
    if (!expectedRange) return rangeNotSatisfiable(object.size);

    // R2ObjectBody.range reports the normalized range actually returned,
    // including suffix requests. Require it unless the requested range is the
    // complete object, where a full-body fallback is byte-for-byte equivalent.
    const returnedRange = object.range || expectedRange;
    const offset = returnedRange.offset;
    const length = returnedRange.length;
    if (
      (!object.range && (expectedRange.offset !== 0 || expectedRange.length !== object.size)) ||
      !Number.isSafeInteger(offset) ||
      !Number.isSafeInteger(length) ||
      offset !== expectedRange.offset ||
      length !== expectedRange.length ||
      length <= 0 ||
      offset + length > object.size
    ) {
      throw new HttpError(500, 'file unavailable');
    }

    headers.set('content-range', 'bytes ' + offset + '-' + (offset + length - 1) + '/' + object.size);
    headers.set('content-length', String(length));
    return new Response(object.body, { status: 206, headers });
  }

  headers.set('content-length', String(object.size));
  return new Response(object.body, { headers });
});
