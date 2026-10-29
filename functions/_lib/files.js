// What may be rendered inline. Everything else (HTML, SVG, XML, scripts, unknown) is forced to download.
// The type is decided here from the file extension in the URL, never from anything the client claims.
// (No video: GitHub's contents API has no range support, so seeking would not work.)
export const INLINE = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  pdf: 'application/pdf',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac',
};

export const NODE_ID = /^[a-z0-9]{8,16}$/;
export const NOTE_PATH = /^notes\/[a-z0-9]{8,16}\.html$/;
export const FILE_PATH = /^files\/[a-z0-9]{8,16}\.[a-z0-9]{1,8}$/;

export function downloadName(raw, fallback) {
  const n = String(raw || '').replace(/[\x00-\x1f\x7f"\\/:*?<>|]/g, '_').trim().slice(0, 120);
  return n || fallback;
}

export const contentDisposition = (kind, name) =>
  `${kind}; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`;
