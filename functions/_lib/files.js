// What may be rendered inline. Everything else (HTML, SVG, XML, scripts, unknown)
// remains an attachment. Video is intentionally excluded until seeking is verified.
export const INLINE = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  pdf: 'application/pdf',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac',
};

// R2 treats malformed and multi-range Range headers as a request for the full
// object. Only pass a syntactically valid single byte range to its parser.
export function isSingleByteRange(value) {
  if (typeof value !== 'string' || value.length > 128) return false;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  return !!match && (match[1] !== '' || match[2] !== '');
}

// Parse one RFC 9110 byte range against the known representation size.
// The returned shape mirrors the normalized offset/length in R2ObjectBody.range.
export function parseByteRange(value, totalSize) {
  if (
    typeof value !== 'string' ||
    value.length > 128 ||
    !Number.isSafeInteger(totalSize) ||
    totalSize < 0
  ) return null;

  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;

  const total = BigInt(totalSize);
  if (total === 0n) return null;

  if (!match[1]) {
    const suffixLength = BigInt(match[2]);
    if (suffixLength === 0n) return null;
    const length = suffixLength > total ? total : suffixLength;
    return { offset: Number(total - length), length: Number(length) };
  }

  const offset = BigInt(match[1]);
  if (offset >= total) return null;

  const requestedEnd = match[2] ? BigInt(match[2]) : total - 1n;
  if (requestedEnd < offset) return null;

  const end = requestedEnd >= total ? total - 1n : requestedEnd;
  return {
    offset: Number(offset),
    length: Number(end - offset + 1n),
  };
}

export const NODE_ID = /^[a-z0-9]{8,16}$/;
export const NOTE_PATH = /^notes\/[a-z0-9]{8,16}\.html$/;
export const FILE_PATH = /^files\/[a-z0-9]{8,16}\.[a-z0-9]{1,8}$/;

export function downloadName(raw, fallback) {
  const n = String(raw || '').replace(/[\x00-\x1f\x7f"\\/:*?<>|]/g, '_').trim().slice(0, 120);
  return n || fallback;
}

export const contentDisposition = (kind, name) =>
  kind + "; filename*=UTF-8''" + encodeURIComponent(name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
