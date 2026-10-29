#!/usr/bin/env node
// Builds the data-repo folder layout. Nothing is uploaded; you push the folder to your private repo yourself.
//
//   node scripts/import-legacy.js <legacy.json | -> <out-dir> [--force]
//
// legacy.json = the old single-file app's data. In that page's browser console run:
//     copy(localStorage.getItem('ut.archive.v1'))
// and paste the clipboard into a file. Use "-" as the first argument for an empty archive.
// Dates are kept only if the old data had valid ones; nothing is invented. Every imported node gets imported_at (i).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const force = process.argv.includes('--force');
const [src, out] = args;
if (!src || !out) { console.error('usage: node scripts/import-legacy.js <legacy.json | -> <out-dir> [--force]'); process.exit(2); }
if (existsSync(join(out, 'index.json')) && !force) { console.error(`${out}/index.json already exists. Use --force to overwrite.`); process.exit(2); }

const MAX_NOTE = 2_000_000;
const newId = () => [...randomBytes(12)].map((b) => (b % 36).toString(36)).join('');
const now = new Date().toISOString();
const goodDate = (v) => { if (!v) return null; const t = Date.parse(v); return Number.isNaN(t) ? null : new Date(t).toISOString(); };

let legacy = [];
if (src !== '-') {
  let d = JSON.parse(readFileSync(src, 'utf8'));
  if (typeof d === 'string') d = JSON.parse(d); // copy(localStorage.getItem(..)) is sometimes double-encoded
  legacy = Array.isArray(d) ? d : d.n;
  if (!Array.isArray(legacy)) { console.error('Could not find the node list (expected {"n":[...]}).'); process.exit(2); }
}

const idMap = new Map(legacy.map((n) => [n.id, newId()]));
const nodes = [], notes = [];
let noDate = 0, tooBig = 0;
for (const n of legacy) {
  const node = { id: idMap.get(n.id), p: n.p == null ? null : (idMap.get(n.p) ?? null), k: 'note', t: String(n.t || 'untitled') };
  if (n.s) node.s = 1;
  const c = goodDate(n.c), u = goodDate(n.u);
  if (c) node.c = c;
  if (u) node.u = u;
  if (!c && !u) noDate++;
  node.i = now;
  nodes.push(node);
  if (n.h) {
    if (n.h.length > MAX_NOTE) tooBig++;
    notes.push([node.id, n.h]);
  }
}

mkdirSync(join(out, 'notes'), { recursive: true });
mkdirSync(join(out, 'auth'), { recursive: true });
writeFileSync(join(out, 'archive.json'), JSON.stringify({ format: 1, app: 'noodlebin' }) + '\n');
writeFileSync(join(out, 'index.json'), '{"v":1,"nodes":[\n' + nodes.map((n) => JSON.stringify(n)).join(',\n') + '\n]}\n');
if (!existsSync(join(out, 'auth', 'credentials.json'))) writeFileSync(join(out, 'auth', 'credentials.json'), '[]\n');
for (const [id, html] of notes) writeFileSync(join(out, 'notes', id + '.html'), html);
writeFileSync(join(out, 'README.md'), '# noodlebin data\n\nPrivate data repo for noodlebin. The app commits here; do not edit by hand.\nException: to recover from losing every passkey, set `auth/credentials.json` to `[]`.\n');

console.log(`${nodes.length} nodes, ${notes.length} note bodies written to ${out}`);
if (noDate) console.log(`${noDate} node(s) had no valid dates in the old data; left undated.`);
if (tooBig) console.log(`WARNING: ${tooBig} note(s) are over 2 MB; the app will not save edits to them until they are shortened.`);
console.log(`\nNext:\n  cd ${out} && git init -b main && git add -A && git commit -m "initial data"\n  git remote add origin git@github.com:OWNER/noodlebin-data.git && git push -u origin main`);
