// noodlebin UI. Mutations auto-save after a short pause; Save and Ctrl+S save immediately.
import { api } from './api.js';
import { createSaveScheduler } from './save-policy.js';
import { pickFiles, prepare } from './upload.js';
import { renderFile, clean, imageDownloadDetails } from './viewers.js';

const $ = (s) => document.querySelector(s);
const ed = $('#ed'), fv = $('#fv'), T = $('#tree');
const MAX_NOTE = 2_000_000;
const UI_KEY = 'noodlebin.ui';

// ---- state ----
let S = { nodes: [], rev: '' };   // nodes: {id,p,k,t,s,c,u,i,d, m,z,f,x (files)}; array order = sibling order
let M = new Map();                // id -> node
let loaded = false, dirty = false, saving = false;
const autoSave = createSaveScheduler(() => save('auto'), 1400);
const B = {};                     // note bodies fetched or edited this session
const X = {};                     // search text cache: id -> {u, t}
const dirtyBodies = new Set();    // note ids whose body must be written on save
const pending = new Map();        // uploaded-but-unsaved files: id -> {sha, path}
const gone = new Set();           // repo paths to delete on save (purged items)
let sel = null, ren = null, q = '', trash = false, shown = null, shownId = null, qt = 0;
let open = new Set();
try { const u = JSON.parse(localStorage.getItem(UI_KEY) || '{}'); open = new Set(u.open || []); sel = u.sel || null; } catch { /* first run */ }
const keep = () => { try { localStorage.setItem(UI_KEY, JSON.stringify({ open: [...open], sel })); } catch { /* private mode */ } };

function mobileLayout() { return window.matchMedia('(max-width: 620px)').matches; }
function setTreeOpen(opened) {
  const tree = $('#tp'), backdrop = $('#tree-backdrop'), button = $('#btree');
  tree.classList.toggle('open', opened);
  backdrop.hidden = !opened;
  button.setAttribute('aria-expanded', String(opened));
}
function toggleTree() {
  if (mobileLayout()) setTreeOpen(!$('#tp').classList.contains('open'));
  else $('#tp').classList.toggle('x');
}
function closeTreeOnMobile() { if (mobileLayout()) setTreeOpen(false); }
function syncTreeLayout() {
  $('#tp').classList.remove('open', 'x');
  $('#tree-backdrop').hidden = true;
  $('#btree').setAttribute('aria-expanded', 'false');
}

// ---- helpers ----
const by = (id) => M.get(id);
const iso = () => new Date().toISOString();
const uid = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => (b % 36).toString(36)).join('');
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function h(t, c, x) { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
function msg(m, s) { $('#st').textContent = m; $('#st').className = s === 'err' ? 'err' : ''; $('#dot').className = 'status-indicator ' + (s || ''); }
const fail = (e) => msg((e && e.message) || 'error', 'err');
const idleMsg = () => (dirty ? msg('unsaved changes', 'busy') : msg('ready', 'ok'));
function markDirty() {
  dirty = true;
  $('#bsv').classList.add('dirty');
  msg('unsaved · auto-save shortly', 'busy');
  if (loaded) autoSave.schedule();
}
const txt = (x) => new DOMParser().parseFromString(x || '', 'text/html').body.textContent;
const ser = () => '{"v":1,"nodes":[\n' + S.nodes.map((n) => JSON.stringify(n)).join(',\n') + '\n]}\n'; // stable one-node-per-line archive index

function groupBy(all) {
  const m = new Map();
  for (const n of S.nodes) if (all || !n.d) { const k = n.p || null; if (!m.has(k)) m.set(k, []); m.get(k).push(n); }
  return m;
}
const kids = (p) => S.nodes.filter((n) => !n.d && (n.p || null) === (p || null));
function subtree(n) { const m = groupBy(true), out = []; (function w(x) { out.push(x); (m.get(x.id) || []).forEach(w); })(n); return out; }
function under(a, b) { for (let x = b; x; x = by(x.p)) if (x === a) return true; return false; }
function path(n) { const a = []; for (let x = n; x; x = by(x.p)) a.unshift(x.t); return a.join(' / '); }
const cur = () => by(sel);
const liveSel = () => { const n = cur(); return n && !n.d ? n : null; };

// ---- dialog ----
function confirmBox(title, text, okLabel) {
  return new Promise((res) => {
    const o = $('#ov');
    $('#dt').textContent = title; $('#dd').textContent = text; $('#dy').textContent = okLabel;
    o.hidden = false; $('#dc').focus();
    const done = (v) => { o.hidden = true; o.onkeydown = null; $('#dc').onclick = $('#dy').onclick = null; res(v); };
    $('#dc').onclick = () => done(false);
    $('#dy').onclick = () => done(true);
    o.onkeydown = (e) => { if (e.key === 'Escape') done(false); };
  });
}

// ---- editor <-> memory ----
function commitEditor() {
  if (ed.hidden || !shownId || shownId !== ed.dataset.id) return;
  const v = ed.innerHTML === '<br>' ? '' : ed.innerHTML;
  if (v === shown) return;
  const n = by(shownId);
  if (!n) return;
  B[shownId] = v; shown = v; n.u = iso(); dirtyBodies.add(shownId); markDirty();
}

async function loadBody(n) {
  const id = n.id;
  if (B[id] === undefined) {
    ed.contentEditable = 'false'; ed.textContent = ''; msg('loading...', 'busy');
    try { B[id] = await api.note(id); } catch (e) { if (sel === id) fail(e); return; }
    idleMsg();
  }
  if (sel !== id) return;
  ed.innerHTML = clean(B[id]);
  shown = ed.innerHTML === '<br>' ? '' : ed.innerHTML; shownId = id;
  ed.contentEditable = 'true';
}

function show() {
  const n = liveSel(), isNote = !!n && n.k === 'note';
  $('#emp').hidden = !!n; ed.hidden = !isNote; fv.hidden = !n || isNote;
  ed.dataset.id = isNote ? n.id : ''; shown = null; shownId = null;
  if (n && n.k === 'file') renderFile(fv, n, pending.has(n.id));
  else if (n && n.k === 'folder') { fv.textContent = ''; const c = kids(n.id).length; fv.append(h('div', 'fi', `folder \u00b7 ${c} item${c === 1 ? '' : 's'}`)); }
  if (isNote) loadBody(n);
}

function pick(id) { commitEditor(); sel = id; keep(); show(); render(); closeTreeOnMobile(); }

// ---- search ----
const fon = () => $('#fm').value || $('#fy').value.trim() || $('#fw').value;
const sm = () => q || fon();
function dm(n) {
  if (!fon()) return true;
  const v = n[$('#fd').value]; if (!v) return false;
  const d = new Date(v), m = $('#fm').value, y = $('#fy').value.trim(), w = $('#fw').value, dd = d.getDate();
  if (m && d.getMonth() + 1 !== +m) return false;
  if (y && String(d.getFullYear()) !== y) return false;
  if (w && (dd < (w - 1) * 7 + 1 || (w < 4 && dd > w * 7))) return false;
  return true;
}

const idb = (() => {
  let p;
  const db = () => (p ??= new Promise((res, rej) => {
    const r = indexedDB.open('noodlebin', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('t', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  return {
    async get(id) { try { const d = await db(); return await new Promise((r) => { const g = d.transaction('t').objectStore('t').get(id); g.onsuccess = () => r(g.result); g.onerror = () => r(); }); } catch { /* no idb */ } },
    async put(v) { try { (await db()).transaction('t', 'readwrite').objectStore('t').put(v); } catch { /* no idb */ } },
  };
})();

// Body search needs every note's text. Fetched once per device, cached in IndexedDB, refreshed when a note's modified time changes.
async function indexAll() {
  const todo = S.nodes.filter((n) => !n.d && n.k === 'note');
  let done = 0;
  const one = async (n) => {
    const u = n.u || '';
    if (X[n.id] && X[n.id].u === u) return;
    let body = B[n.id];
    if (body === undefined) {
      const c = await idb.get(n.id);
      if (c && c.u === u) { X[n.id] = c; return; }
      try { body = await api.note(n.id); } catch { return; }
    }
    X[n.id] = { id: n.id, u, t: txt(body).toLowerCase() };
    idb.put(X[n.id]);
  };
  const work = async () => { while (todo.length) { await one(todo.pop()); if (++done % 10 === 0) msg('indexing ' + done, 'busy'); } };
  await Promise.all([work(), work(), work(), work()]);
  idleMsg();
}

function upd() {
  $('#qx').hidden = !sm(); $('#qf').classList.toggle('act', !!fon());
  clearTimeout(qt); render();
  if (q) { const mine = q; qt = setTimeout(async () => { await indexAll(); if (q === mine) render(); }, 200); }
}
function fl(o) { const f = $('#flt'); f.hidden = o ? false : !f.hidden; if (!f.hidden) $('#fm').focus(); }
function qc() { q = ''; $('#q').value = ''; $('#fm').value = $('#fw').value = $('#fy').value = ''; upd(); }

// ---- tree rendering ----
function render() {
  const n0 = liveSel();
  $('#tt').textContent = n0 ? n0.t : ''; $('#pp').textContent = n0 && n0.p ? path(by(n0.p)) : ''; $('#sn').textContent = n0 ? n0.t : 'none';
  T.textContent = '';
  if (trash) return renderTrash();
  const CM = groupBy(false);
  const icon = (n) => (n.s ? ['ic s', '\u2605'] : n.k === 'folder' ? ['ic', '\u25A3'] : n.k === 'file' ? ['ic f', '\u25A1'] : ['ic', '\u25C8']);

  function row(n, dp, bm) {
    const r = h('div', 'tn' + (!bm && n.id === sel ? ' on' : '')); r.dataset.id = n.id; r.style.paddingLeft = (dp * 12 + 4) + 'px';
    const hk = (CM.get(n.id) || []).length, isOpen = open.has(n.id);
    const tg = h('span', 'tg', bm || sm() ? '' : hk ? (isOpen ? '\u25BC' : '\u25B6') : ' ');
    tg.onclick = (e) => { e.stopPropagation(); if (hk) { isOpen ? open.delete(n.id) : open.add(n.id); keep(); render(); } };
    let lb = h('span', 'lb', n.t);
    if (ren === n.id && !bm && !sm()) {
      const i = h('input'); i.value = n.t; i.onclick = (e) => e.stopPropagation();
      i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = n.t; i.blur(); } };
      i.onblur = () => { ren = null; const v = i.value.trim() || n.t; if (v !== n.t) { n.t = v; n.u = iso(); markDirty(); } render(); };
      lb = i; setTimeout(() => { i.focus(); i.select(); });
    }
    const [ic, ch] = icon(n);
    r.append(tg, h('span', ic, ch), lb);
    r.onclick = () => pick(n.id); r.ondblclick = () => { ren = n.id; render(); };
    if (!bm && !sm()) {
      r.draggable = true;
      r.ondragstart = (e) => e.dataTransfer.setData('text', n.id);
      r.ondragover = (e) => e.preventDefault();
      r.ondrop = (e) => {
        e.preventDefault(); e.stopPropagation();
        if (e.dataTransfer.files.length) { if (n.k !== 'file') addFiles([...e.dataTransfer.files], n.id); return; }
        const s = by(e.dataTransfer.getData('text'));
        if (s && n.k !== 'file' && !under(s, n)) { reparent(s, n.id); }
      };
    }
    T.append(r);
  }

  if (sm()) {
    const fk = $('#fd').value;
    const f = S.nodes.filter((n) => !n.d && (!q || (n.t + ' ' + (n.f || '') + ' ' + (X[n.id] ? X[n.id].t : '')).toLowerCase().includes(q)) && dm(n));
    T.append(h('div', 'h2', f.length + ' result' + (f.length === 1 ? '' : 's')));
    f.sort((a, b) => ((b[fk] || '') < (a[fk] || '') ? -1 : 1));
    f.forEach((n) => {
      const r = h('div', 'tn rs' + (n.id === sel ? ' on' : '')), b = h('div', 'rb'); r.dataset.id = n.id; r.tabIndex = 0;
      b.append(h('div', 'lb', n.t), h('div', 'rm', (n[fk] ? (fk === 'c' ? 'created ' : 'modified ') + n[fk].slice(0, 10) : 'no date') + ' \u00b7 ' + path(n)));
      r.append(b); r.onclick = () => pick(n.id); r.onkeydown = (e) => { if (e.key === 'Enter') pick(n.id); };
      T.append(r);
    });
    return;
  }
  const st = S.nodes.filter((n) => !n.d && n.s);
  if (st.length) { T.append(h('div', 'h2', '\u2605 bookmarks')); st.forEach((n) => row(n, 0, true)); }
  (function walk(p, dp) { (CM.get(p) || []).forEach((n) => { row(n, dp); if (open.has(n.id)) walk(n.id, dp + 1); }); })(null, 0);
}

function renderTrash() {
  const roots = S.nodes.filter((n) => n.d && !(by(n.p) && by(n.p).d === n.d)).sort((a, b) => (a.d < b.d ? 1 : -1));
  const hd = h('div', 'h2', 'trash \u00b7 ' + roots.length), back = h('button', 'tb-btn', 'back');
  back.onclick = () => { trash = false; render(); }; hd.append(back); T.append(hd);
  roots.forEach((n) => {
    const r = h('div', 'tr'), rs = h('button', 'tb-btn', 'restore'), pg = h('button', 'tb-btn dng', 'purge');
    const lb = h('span', 'lb', n.t); lb.title = n.t;
    rs.onclick = () => restore(n); pg.onclick = () => askPurge(n);
    r.append(lb, h('span', 'rm', n.d.slice(0, 10)), rs, pg); T.append(r);
  });
}

// ---- tree operations (all in memory; none touch modified time except rename/body) ----
function addNode(n) { S.nodes.push(n); M.set(n.id, n); }
function add(p, k = 'note') {
  commitEditor();
  const n = { id: uid(), p: p || null, k, t: k === 'folder' ? 'new folder' : 'new node', c: iso(), u: iso() };
  addNode(n); if (k === 'note') B[n.id] = ''; if (p) open.add(p);
  trash = false; markDirty(); pick(n.id); ren = n.id; render();
}
async function dup(n) {
  commitEditor();
  const c = { id: uid(), p: n.p, k: n.k, t: n.t + ' (copy)', c: iso(), u: iso() };
  if (n.k === 'note') {
    try { B[c.id] = B[n.id] ?? await api.note(n.id); } catch (e) { return fail(e); }
    dirtyBodies.add(c.id);
  }
  addNode(c); markDirty(); pick(c.id);
}
function mv(n, d) {
  const s = kids(n.p), j = s.indexOf(n) + d;
  if (j < 0 || j >= s.length) return;
  const a = S.nodes.indexOf(n), b = S.nodes.indexOf(s[j]);
  S.nodes[a] = s[j]; S.nodes[b] = n; markDirty(); render();
}
function reparent(n, pid) { // becomes last child of pid
  n.p = pid; if (pid) open.add(pid);
  S.nodes.splice(S.nodes.indexOf(n), 1); S.nodes.push(n); markDirty(); render();
}
function out(n) {
  const p = by(n.p); if (!p) return;
  n.p = p.p || null;
  S.nodes.splice(S.nodes.indexOf(n), 1); S.nodes.splice(S.nodes.indexOf(p) + 1, 0, n); markDirty(); render();
}
function inn(n) {
  const s = kids(n.p), i = s.indexOf(n);
  if (i < 1) return;
  if (s[i - 1].k === 'file') return msg('a file cannot hold other nodes', 'err');
  reparent(n, s[i - 1].id);
}
function toggleBookmark(n) { if (n.s) delete n.s; else n.s = 1; markDirty(); render(); }

function trashNode(n) {
  const t = iso(), all = subtree(n);
  all.forEach((x) => { if (!x.d) x.d = t; });
  if (all.some((x) => x.id === sel)) { const f = S.nodes.find((x) => !x.d); sel = f ? f.id : null; }
  markDirty(); pick(sel);
}
function restore(n) {
  const t = n.d;
  subtree(n).forEach((x) => { if (x.d === t) delete x.d; });
  const p = by(n.p); if (n.p && (!p || p.d)) n.p = null;
  markDirty(); render();
}
function purge(n) {
  const all = subtree(n), ids = new Set(all.map((x) => x.id));
  all.forEach((x) => {
    if (x.k === 'note') gone.add(`notes/${x.id}.html`);
    if (x.k === 'file') gone.add(`files/${x.id}.${x.x}`);
    pending.delete(x.id); dirtyBodies.delete(x.id); delete B[x.id]; delete X[x.id]; M.delete(x.id);
  });
  S.nodes = S.nodes.filter((x) => !ids.has(x.id));
  markDirty(); render();
}

async function askDel(n) {
  const c = subtree(n).filter((x) => x !== n && !x.d).length;
  if (await confirmBox(`Delete "${n.t}"?`, (c ? `This also moves ${c} child node${c > 1 ? 's' : ''} to the trash. ` : '') + 'You can restore it from View > Trash until you purge it.', 'Delete')) trashNode(n);
}
async function askPurge(n) {
  const c = subtree(n).length - 1;
  if (await confirmBox(`Purge "${n.t}"?`, (c ? `This also purges ${c} child node${c > 1 ? 's' : ''}. ` : '') + 'It is permanently removed from R2 when the archive auto-saves.', 'Purge')) purge(n);
}
async function emptyTrash() {
  const roots = S.nodes.filter((n) => n.d && !(by(n.p) && by(n.p).d === n.d));
  if (!roots.length) return msg('trash is empty');
  if (await confirmBox('Empty trash?', `Permanently removes ${roots.length} item${roots.length > 1 ? 's' : ''} from R2 when the archive auto-saves.`, 'Purge all')) roots.forEach((r) => by(r.id) && purge(r));
}

async function addFiles(list, parent) {
  let added = 0;
  for (const f of list) {
    try {
      msg('uploading ' + f.name + '...', 'busy');
      const r = await prepare(f);
      const n = { id: uid(), p: parent || null, k: 'file', t: r.name, c: iso(), u: iso(), m: r.mime, z: r.size, f: r.name, x: r.ext };
      addNode(n); pending.set(n.id, { sha: r.sha, path: `files/${n.id}.${r.ext}` });
      if (parent) open.add(parent);
      added++;
    } catch (e) { fail(e); }
  }
  if (added) { markDirty(); render(); }
}
const uploadTo = (n) => pickFiles((fl) => addFiles(fl, n ? (n.k === 'file' ? n.p : n.id) : null));

// ---- save: one commit ----
function lock(on) {
  $('#shell').classList.toggle('sv', on);
  if (!ed.hidden && shownId) ed.contentEditable = on ? 'false' : 'true';
}
async function save(source = 'manual') {
  if (saving) return;
  commitEditor();
  autoSave.cancel();
  if (!loaded) return msg('archive not loaded. Reload the page before saving.', 'err');
  if (!dirty) return msg('nothing to save');
  const put = [];
  for (const id of dirtyBodies) {
    if (!by(id)) continue;
    if (B[id].length > MAX_NOTE) return msg(`"${by(id).t}" is over 2 MB. Move big content into an uploaded file.`, 'err');
    put.push({ path: `notes/${id}.html`, content: B[id] });
  }
  const blobs = [...pending].filter(([id]) => by(id)).map(([, p]) => ({ path: p.path, sha: p.sha }));
  saving = true; lock(true); msg(source === 'auto' ? 'auto-saving…' : 'saving…', 'busy');
  try {
    const r = await api.save({ rev: S.rev, index: ser(), put, blobs, del: [...gone] });
    S.rev = r.rev; dirtyBodies.clear(); pending.clear(); gone.clear(); dirty = false;
    $('#bsv').classList.remove('dirty'); msg((source === 'auto' ? 'auto-saved ' : 'saved ') + new Date().toTimeString().slice(0, 8), 'ok');
  } catch (e) { fail(e); } finally { saving = false; lock(false); show2(); }
}
function show2() { const n = liveSel(); if (n && n.k === 'file') renderFile(fv, n, pending.has(n.id)); } // file may no longer be "pending"

// ---- rich text ----
function ex(c, v) {
  if (ed.hidden) return msg('select a note first');
  const s = getSelection();
  if (!s.rangeCount || !ed.contains(s.anchorNode)) { ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); s.removeAllRanges(); s.addRange(r); }
  const before = ed.innerHTML;
  document.execCommand(c, false, v);
  if (ed.innerHTML !== before) markDirty();
}
function img(f) {
  const r = new FileReader();
  r.onload = () => {
    const m = new Image();
    m.onload = () => { const k = Math.min(1, 800 / m.width), c = document.createElement('canvas'); c.width = m.width * k; c.height = m.height * k; c.getContext('2d').drawImage(m, 0, 0, c.width, c.height); ex('insertImage', c.toDataURL('image/jpeg', .82)); };
    m.src = r.result;
  };
  r.readAsDataURL(f);
}
function pickImg() { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => { if (i.files[0]) img(i.files[0]); }; i.click(); }
function downloadImage(im) {
  const details = imageDownloadDetails(im.getAttribute('src') || '', im.alt || ((cur() && cur().t) ? cur().t + ' image' : 'image'));
  if (!details) return msg('this image cannot be downloaded', 'err');
  const a = h('a'); a.href = details.href; a.download = details.filename; a.hidden = true;
  document.body.append(a); a.click(); a.remove();
}
function ask(ph, cb) {
  const s = getSelection(), r = s.rangeCount ? s.getRangeAt(0).cloneRange() : null, i = $('#ask'), p = $('#pop');
  const b = r && ed.contains(r.commonAncestorContainer) && r.getClientRects().length ? r.getBoundingClientRect() : ed.getBoundingClientRect();
  p.hidden = false;
  p.style.left = Math.max(4, Math.min(b.left, innerWidth - p.offsetWidth - 4)) + 'px';
  p.style.top = Math.max(4, Math.min(b.bottom + 6, innerHeight - p.offsetHeight - 4)) + 'px';
  i.placeholder = ph; i.value = ''; i.focus();
  i.onkeydown = (e) => { if (e.key !== 'Enter' && e.key !== 'Escape') return; const v = e.key === 'Enter' ? i.value.trim() : ''; p.hidden = true; ed.focus(); if (r) { s.removeAllRanges(); s.addRange(r); } if (v) cb(v); };
  i.onblur = () => { p.hidden = true; };
}
const nu = (u) => (/^(https?:|mailto:)/.test(u) ? u : 'https://' + u).replace(/"/g, '');
function selNode(el) { const s = getSelection(), r = document.createRange(); r.selectNodeContents(el); s.removeAllRanges(); s.addRange(r); }
function link() { const t = getSelection().toString(); ask('link url, then Enter', (u) => { u = nu(u); t ? ex('createLink', u) : ex('insertHTML', `<a href="${u}">${esc(u)}</a>`); }); }
function paste() { navigator.clipboard.readText().then((t) => ex('insertText', t)).catch(() => msg('press Ctrl+V to paste')); }

const nop = () => {};
const TBL = '<table>' + ('<tr>' + '<td><br></td>'.repeat(3) + '</tr>').repeat(3) + '</table><p><br></p>';
const INS = [{ l: 'Image...', f: pickImg }, { l: 'Table', f: () => ex('insertHTML', TBL) }, { l: 'Codebox', f: () => ex('insertHTML', '<pre>code</pre><p><br></p>') }, { l: 'Timestamp', f: () => ex('insertText', new Date().toLocaleString('sv').slice(0, 16)) }, { l: 'Horizontal rule', f: () => ex('insertHorizontalRule') }, { l: 'Link...', f: link }];
const FMT = [{ l: 'Heading 1', f: () => ex('formatBlock', 'h1') }, { l: 'Heading 2', f: () => ex('formatBlock', 'h2') }, { l: 'Normal text', f: () => ex('formatBlock', 'div') }, { l: 'Strikethrough', f: () => ex('strikeThrough') }, { l: 'Monospace', f: () => ex('insertHTML', '<code>' + esc(getSelection().toString() || 'code') + '</code>&nbsp;') }];
const LST = [{ l: 'Bullet list', f: () => ex('insertUnorderedList') }, { l: 'Numbered list', f: () => ex('insertOrderedList') }, { l: 'To-do item', f: () => ex('insertHTML', '<span class="td" contenteditable="false">[ ]</span>&nbsp;') }];
const CMB = [{ l: 'Insert', s: INS }, { l: 'Format', s: FMT }, { l: 'Lists', s: LST }, '-', { l: 'Paste', f: paste }];
const CMS = [{ l: 'Cut', f: () => ex('cut') }, { l: 'Copy', f: () => ex('copy') }, { l: 'Paste', f: paste }, '-', { l: 'Bold', f: () => ex('bold') }, { l: 'Italic', f: () => ex('italic') }, { l: 'Underline', f: () => ex('underline') }, { l: 'Link...', f: link }, '-', { l: 'Format', s: FMT }];

function nodeMenu(n) {
  const it = [{ l: 'New node', f: () => add(n.p) }];
  if (n.k !== 'file') it.push({ l: 'New child node', f: () => add(n.id) }, { l: 'New folder', f: () => add(n.id, 'folder') });
  it.push({ l: 'Upload file...', f: () => uploadTo(n) }, '-', { l: 'Rename', k: 'F2', f: () => { ren = n.id; render(); } });
  if (n.k !== 'file') it.push({ l: 'Duplicate', f: () => dup(n) });
  it.push('-', { l: 'Move up', f: () => mv(n, -1) }, { l: 'Move down', f: () => mv(n, 1) }, { l: 'Move out', f: () => out(n) }, { l: 'Move in', f: () => inn(n) },
    '-', { l: n.s ? '\u2605 Remove bookmark' : '\u2605 Bookmark', f: () => toggleBookmark(n) }, '-', { l: 'Delete...', f: () => askDel(n) });
  return it;
}
const NEW = [{ l: 'New node', f: () => add(null) }, { l: 'New folder', f: () => add(null, 'folder') }, { l: 'Upload file...', f: () => uploadTo(null) }];

// ---- menus ----
function bm(items) {
  const m = h('div', 'menu'); m.setAttribute('role', 'menu');
  items.forEach((i) => {
    if (i === '-') { m.append(h('div', 'sep')); return; }
    const d = h('div', 'mi'); d.tabIndex = -1; d.setAttribute('role', 'menuitem'); d.append(h('span', '', i.l));
    if (i.k) d.append(h('span', 'k', i.k));
    if (i.s) {
      d.classList.add('sub'); d.append(bm(i.s));
      d.onclick = (e) => { if (e.target.closest('.mi') !== d) return; const o = d.classList.contains('open'); [...d.parentNode.children].forEach((x) => x.classList.remove('open')); if (!o) d.classList.add('open'); };
    } else d.onclick = (e) => { e.stopPropagation(); closeM(); i.f(); };
    m.append(d);
  });
  return m;
}
const closeM = () => document.querySelectorAll('.menu.root').forEach((m) => m.remove());
function menu(items, x, y, kb) {
  closeM(); const m = bm(items); m.classList.add('root'); document.body.append(m);
  const w = m.offsetWidth; m.classList.toggle('flip', x + w * 2 > innerWidth);
  m.style.left = Math.max(0, Math.min(x, innerWidth - w - 4)) + 'px'; m.style.top = Math.max(0, Math.min(y, innerHeight - m.offsetHeight - 4)) + 'px';
  if (kb) { const f = m.querySelector('.mi'); if (f) f.focus(); }
}
function ctx(t, x, y) {
  if (t.closest('input')) return false;
  const r = t.closest('.tn');
  if (r) { const n = by(r.dataset.id); if (sel !== n.id) pick(n.id); menu(nodeMenu(n), x, y); return true; }
  if (t.closest('#tp') && !trash) { menu(NEW, x, y); return true; }
  if (t.closest('#bd') && !ed.hidden) {
    const a = t.closest('a'), im = t.closest('img'), td = t.closest('td'), s = getSelection(), hasSel = s.rangeCount && !s.isCollapsed && ed.contains(s.anchorNode);
    let it = [];
    if (a) it = [{ l: 'Open link', f: () => window.open(a.href, '_blank', 'noopener') }, { l: 'Copy link', f: () => navigator.clipboard.writeText(a.href).catch(nop) }, { l: 'Edit link', f: () => { selNode(a); ask('link url, then Enter', (u) => { const next = nu(u); if (a.getAttribute('href') !== next) { a.setAttribute('href', next); markDirty(); } }); } }, { l: 'Remove link', f: () => { selNode(a); ex('unlink'); } }, '-'];
    else if (im) it = [{ l: 'Download image', f: () => downloadImage(im) }, { l: 'Alt text...', f: () => ask('alt text, then Enter', (v) => { if (im.alt !== v) { im.alt = v; markDirty(); } }) }, { l: 'Remove image', f: () => { im.remove(); markDirty(); } }, '-'];
    else if (td) it = [{ l: 'Add row below', f: () => { const rw = td.parentNode, nr = rw.cloneNode(true); [...nr.cells].forEach((c) => { c.innerHTML = '<br>'; }); rw.after(nr); markDirty(); } }, { l: 'Delete row', f: () => { const tb = td.closest('table'); (tb.rows.length > 1 ? td.parentNode : tb).remove(); markDirty(); } }, { l: 'Delete table', f: () => { td.closest('table').remove(); markDirty(); } }, '-'];
    menu(it.concat(hasSel ? CMS : CMB), x, y); return true;
  }
  return false;
}
document.addEventListener('contextmenu', (e) => { if (ctx(e.target, e.clientX, e.clientY)) e.preventDefault(); });
let lp;
document.addEventListener('touchstart', (e) => { const t = e.touches[0], el = e.target; lp = setTimeout(() => ctx(el, t.clientX, t.clientY), 550); }, { passive: true });
['touchend', 'touchmove', 'touchcancel'].forEach((k) => document.addEventListener(k, () => clearTimeout(lp), { passive: true }));
document.addEventListener('mousedown', (e) => { if (e.target.closest('.menu')) e.preventDefault(); else { closeM(); if (e.target.closest('.tb-btn,.mb')) e.preventDefault(); } });
const mitems = (m) => [...m.children].filter((c) => c.classList.contains('mi'));
document.addEventListener('keydown', (e) => {
  const k = e.key, m = document.querySelector('.menu.root');
  if (k === 'Escape' && mobileLayout() && $('#tp').classList.contains('open')) { setTreeOpen(false); return; }
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 's') { e.preventDefault(); save(); return; }
  if (saving) { e.preventDefault(); return; }
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'f') { e.preventDefault(); $('#q').focus(); $('#q').select(); return; }
  if (k === 'F2' && liveSel() && !sm() && !trash) { e.preventDefault(); ren = sel; render(); return; }
  if (!m) return;
  if (k === 'Escape') { closeM(); return; }
  const f = document.activeElement, c = f && f.classList.contains('mi') ? f : null, ml = c ? c.parentNode : m;
  if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); const it = mitems(ml); let i = it.indexOf(c); i = k === 'ArrowDown' ? (i + 1) % it.length : (i <= 0 ? it.length - 1 : i - 1); it[i].focus(); }
  else if (k === 'ArrowRight' && c && c.classList.contains('sub')) { e.preventDefault(); c.classList.add('open'); mitems(c.querySelector('.menu'))[0].focus(); }
  else if (k === 'ArrowLeft' && ml !== m) { e.preventDefault(); const pr = ml.parentNode; pr.classList.remove('open'); pr.focus(); }
  else if ((k === 'Enter' || k === ' ') && c) { e.preventDefault(); c.click(); }
});
addEventListener('resize', closeM);
addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

const MB = {
  Edit: () => [{ l: 'Save', k: 'Ctrl+S', f: save }, '-', { l: 'Undo', f: () => ex('undo') }, { l: 'Redo', f: () => ex('redo') }, '-', { l: 'Insert', s: INS }, { l: 'Format', s: FMT }, { l: 'Lists', s: LST }],
  View: () => [
    { l: 'Show / hide tree', f: toggleTree },
    { l: trash ? 'Show tree' : 'Trash', f: () => { trash = !trash; render(); } },
    { l: 'Empty trash...', f: emptyTrash }, '-',
    { l: 'Sign out', f: async () => {
      commitEditor();
      if (dirty) await save('sign-out');
      if (dirty) return msg('sign-out cancelled: save failed. Retry Save.', 'err');
      try { await api.logout(); } catch (e) { return fail(e); }
      location.href = '/login';
    } },
  ],
  Tree: () => { const n = liveSel(); return (n ? nodeMenu(n) : NEW).concat(['-', { l: 'Expand all', f: () => { S.nodes.forEach((n2) => open.add(n2.id)); keep(); render(); } }, { l: 'Collapse all', f: () => { open.clear(); keep(); render(); } }]); },
  Search: () => [{ l: 'Find in archive', k: 'Ctrl+F', f: () => $('#q').focus() }, { l: 'Date filters...', f: () => fl(1) }],
  Help: () => [
    { l: 'Edits auto-save after a short pause', f: nop },
    { l: 'Save or Ctrl+S saves immediately', f: () => save('manual') },
    { l: 'Search, navigation and downloads do not save', f: nop },
    { l: 'Sign out saves pending edits first', f: nop },
    { l: 'Right-click or long-press for page and tree actions', f: nop },
    { l: 'F2 renames the selected node; Ctrl+F searches', f: nop },
  ],
};
$('#btree').onclick = toggleTree;
$('#tree-backdrop').onclick = () => setTreeOpen(false);
document.querySelectorAll('.mb').forEach((b) => {
  b.tabIndex = 0; b.setAttribute('role', 'menuitem');
  const o = (kb) => { const r = b.getBoundingClientRect(); menu(MB[b.dataset.m](), r.left, r.bottom, kb); };
  b.onclick = () => o(false);
  b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); o(true); } };
});
document.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => ex(b.dataset.c); });
$('#bsv').onclick = () => save('manual');
$('#bn').onclick = () => add(liveSel() ? liveSel().p : null);
$('#bs').onclick = () => { const n = liveSel(); add(n && n.k !== 'file' ? n.id : n ? n.p : null); };
$('#bu').onclick = () => uploadTo(liveSel());
$('#bf').onclick = () => add(null);
(() => { let o = '<option value="">any</option>'; 'January February March April May June July August September October November December'.split(' ').forEach((m, i) => { o += `<option value="${i + 1}">${m}</option>`; }); $('#fm').innerHTML = o; })();
$('#q').oninput = (e) => { q = e.target.value.trim().toLowerCase(); upd(); };
['#fd', '#fm', '#fw', '#fy'].forEach((s) => { $(s).oninput = upd; });
$('#qf').onclick = () => fl(); $('#qx').onclick = qc; $('#fc').onclick = qc;
$('#bd').onclick = (e) => { if (e.target === $('#bd') && !ed.hidden) ed.focus(); };
ed.addEventListener('input', () => { if (ed.innerHTML === '<br>') ed.innerHTML = ''; markDirty(); });
ed.addEventListener('click', (e) => {
  const t = e.target;
  if (t.classList.contains('td')) { t.classList.toggle('on'); t.textContent = t.classList.contains('on') ? '[x]' : '[ ]'; markDirty(); }
  const a = t.closest('a'); if (a && (e.ctrlKey || e.metaKey)) window.open(a.href, '_blank', 'noopener');
});
ed.addEventListener('paste', (e) => {
  const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'));
  if (f) { e.preventDefault(); img(f); return; }
  const html = e.clipboardData.getData('text/html');
  if (html) { e.preventDefault(); ex('insertHTML', clean(html)); }
});
ed.addEventListener('drop', (e) => { const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); img(f); } });
const T0 = $('#tree');
T0.ondragover = (e) => e.preventDefault();
T0.ondrop = (e) => {
  if (e.target !== T0) return; e.preventDefault();
  if (e.dataTransfer.files.length) { addFiles([...e.dataTransfer.files], null); return; }
  const s = by(e.dataTransfer.getData('text')); if (s) reparent(s, null);
};

// ---- boot ----
async function init() {
  msg('loading...', 'busy');
  try {
    const { rev, data } = await api.index();
    S.rev = rev; S.nodes = Array.isArray(data.nodes) ? data.nodes : [];
    M = new Map(S.nodes.map((n) => [n.id, n])); loaded = true; msg('ready', 'ok');
    if (dirty) autoSave.schedule();
  } catch (e) { fail(e); }
  if (!liveSel()) sel = (S.nodes.find((n) => !n.d) || {}).id || null;
  show(); render();
}
addEventListener('resize', () => { closeM(); syncTreeLayout(); });
init();
