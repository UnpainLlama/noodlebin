// Rendering of file nodes, and the HTML cleaner used for pasted and loaded note content.
const INLINE = {
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', avif: 'image',
  pdf: 'pdf', mp3: 'audio', m4a: 'audio', wav: 'audio', ogg: 'audio', flac: 'audio',
};

export const fileUrl = (n, dl) =>
  `/api/files/${n.id}.${n.x}?name=${encodeURIComponent(n.f || n.t)}${dl ? '&dl=1' : ''}`;

const IMAGE_EXTS = /^(png|jpe?g|gif|webp|avif)$/i;

function safeImageFilename(value, ext) {
  let name = String(value || 'image').replace(/[\\x00-\\x1f\\x7f"\\\\/:*?<>|]/g, '_').trim().slice(0, 120);
  if (!name) name = 'image';
  return /\\.[a-z0-9]{1,8}$/i.test(name) ? name : name + '.' + ext;
}

// Build a safe download target for note-embedded data images and private R2 image URLs.
// External URLs are intentionally rejected: clean() does not permit external image sources.
export function imageDownloadDetails(src, requestedName = 'image') {
  if (typeof src !== 'string' || !src) return null;

  const data = /^data:(image\\/(?:png|jpeg|gif|webp));base64,/i.exec(src);
  if (data) {
    const ext = data[1].split('/')[1].toLowerCase().replace('jpeg', 'jpg');
    return { href: src, filename: safeImageFilename(requestedName, ext) };
  }

  let url;
  try { url = new URL(src, 'https://noodlebin.invalid'); } catch { return null; }
  if (url.origin !== 'https://noodlebin.invalid') return null;
  const match = /^\\/api\\/files\\/[a-z0-9]{8,16}\\.(png|jpe?g|gif|webp|avif)$/i.exec(url.pathname);
  if (!match || !IMAGE_EXTS.test(match[1])) return null;

  const ext = match[1].toLowerCase();
  const filename = safeImageFilename(url.searchParams.get('name') || requestedName, ext);
  url.searchParams.set('name', filename);
  url.searchParams.set('dl', '1');
  return { href: url.pathname + url.search, filename };
}

const size = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

function el(t, c, x) {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (x != null) e.textContent = x;
  return e;
}

export function renderFile(box, n, pending) {
  box.textContent = '';
  box.append(el('div', 'fi', `${n.f || n.t} \u00b7 ${n.m || 'file'} \u00b7 ${size(n.z || 0)}`));
  if (pending) {
    box.append(el('div', 'fi', 'Uploaded, not saved yet. Press [save] to add it to the archive.'));
    return;
  }
  const url = fileUrl(n);
  const kind = INLINE[n.x];
  if (kind === 'image') {
    const i = el('img'); i.src = url; i.alt = n.t; box.append(i);
  } else if (kind === 'pdf') {
    const f = el('iframe'); f.src = url; f.title = n.t; box.append(f);
  } else if (kind === 'audio') {
    const a = el('audio'); a.controls = true; a.src = url; box.append(a);
  }
  const d = el('div', 'fi');
  const a = el('a', '', 'download');
  a.href = fileUrl(n, true);
  a.download = n.f || n.t;
  d.append(a);
  box.append(d);
}

// ---- light paste / load cleanup (no server-side sanitizer; CSP is the real backstop) ----
const KEEP = new Set('A B STRONG I EM U S STRIKE DEL BR P DIV SPAN H1 H2 H3 UL OL LI TABLE THEAD TBODY TR TD TH PRE CODE HR IMG BLOCKQUOTE SUB SUP'.split(' '));
const DROP = new Set('SCRIPT STYLE IFRAME OBJECT EMBED LINK META FORM INPUT BUTTON TEXTAREA SELECT SVG MATH TEMPLATE NOSCRIPT BASE TITLE HEAD'.split(' '));
const SAFE_HREF = /^(https?:|mailto:)/i;
const SAFE_IMG = /^(data:image\/(png|jpeg|gif|webp);base64,|\/api\/files\/)/i;

export function clean(html) {
  const doc = new DOMParser().parseFromString('<body>' + (html || ''), 'text/html');
  (function walk(p) {
    for (const n of [...p.childNodes]) {
      if (n.nodeType === 3) continue;
      if (n.nodeType !== 1) { n.remove(); continue; }
      const t = n.tagName.toUpperCase();
      if (DROP.has(t)) { n.remove(); continue; }
      walk(n);
      if (!KEEP.has(t)) { n.replaceWith(...n.childNodes); continue; }
      for (const a of [...n.attributes]) {
        const k = a.name.toLowerCase(), v = a.value;
        const ok =
          (t === 'A' && k === 'href' && SAFE_HREF.test(v)) ||
          (t === 'IMG' && ((k === 'src' && SAFE_IMG.test(v)) || k === 'alt')) ||
          ((t === 'TD' || t === 'TH') && (k === 'colspan' || k === 'rowspan') && /^\d{1,2}$/.test(v)) ||
          (t === 'SPAN' && ((k === 'class' && /^td( on)?$/.test(v)) || (k === 'contenteditable' && v === 'false')));
        if (!ok) n.removeAttribute(a.name);
      }
      if (t === 'IMG' && !n.getAttribute('src')) n.remove();
    }
  })(doc.body);
  return doc.body.innerHTML;
}
