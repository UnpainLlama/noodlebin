// Browser-side file prep: downscale big photos, base64, send to /api/blob. Nothing is committed until Save.
import { api } from './api.js';

export const MAX_FILE = 25 * 1024 * 1024;
const SHRINK_OVER = 1.5 * 1024 * 1024;
const SHRINK_TO = 2400;

export function pickFiles(cb) {
  const i = document.createElement('input');
  i.type = 'file';
  i.multiple = true;
  i.onchange = () => { if (i.files.length) cb([...i.files]); };
  i.click();
}

function shrink(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, SHRINK_TO / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.round(im.width * k);
      c.height = Math.round(im.height * k);
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; // JPEG has no alpha
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => resolve(b), 'image/jpeg', 0.85);
    };
    im.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    im.src = url;
  });
}

function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(new Error('could not read ' + (blob.name || 'file')));
    r.readAsDataURL(blob);
  });
}

// Returns what app.js needs to create the file node.
export async function prepare(file) {
  let blob = file, mime = file.type || 'application/octet-stream', name = file.name;
  if (/^image\/(png|jpeg|webp)$/.test(mime) && file.size > SHRINK_OVER) {
    const s = await shrink(file);
    if (s && s.size < file.size) {
      blob = s; mime = 'image/jpeg';
      name = name.replace(/\.[^.]+$/, '') + '.jpg';
    }
  }
  if (blob.size > MAX_FILE) throw new Error(name + ' is over 25 MB');
  const dot = name.lastIndexOf('.');
  const e = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  const ext = /^[a-z0-9]{1,8}$/.test(e) ? e : 'bin';
  const sha = await api.blob(await toBase64(blob));
  return { sha, size: blob.size, mime, name, ext };
}
