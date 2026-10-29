#!/usr/bin/env node
// Integrity check of a local clone of the data repo (run after migrating it, or whenever you like).
//   node scripts/verify-data.js <path-to-data-repo>
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/verify-data.js <data-repo-dir>'); process.exit(2); }
const problems = [], notes = [];
const bad = (m) => problems.push(m);

let idx;
try { idx = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')); } catch (e) { console.error('index.json missing or invalid: ' + e.message); process.exit(1); }
if (idx.v !== 1 || !Array.isArray(idx.nodes)) { console.error('index.json has the wrong shape'); process.exit(1); }

const ids = new Set(), byId = new Map();
for (const n of idx.nodes) {
  if (!/^[a-z0-9]{8,16}$/.test(n.id || '')) bad(`bad id: ${JSON.stringify(n.id)}`);
  if (ids.has(n.id)) bad(`duplicate id ${n.id}`);
  ids.add(n.id); byId.set(n.id, n);
  if (!['note', 'folder', 'file'].includes(n.k)) bad(`${n.id}: unknown kind ${n.k}`);
}
const refs = new Set();
for (const n of idx.nodes) {
  if (n.p != null && !byId.has(n.p)) bad(`${n.id} "${n.t}": parent ${n.p} does not exist`);
  if (n.p != null && byId.get(n.p)?.k === 'file') bad(`${n.id}: parent is a file`);
  const seen = new Set();
  for (let x = n; x; x = byId.get(x.p)) { if (seen.has(x.id)) { bad(`cycle through ${n.id}`); break; } seen.add(x.id); }
  if (n.k === 'file') {
    const p = `files/${n.id}.${n.x}`;
    refs.add(p);
    if (!existsSync(join(dir, p))) bad(`${n.id} "${n.t}": file missing (${p})`);
  }
  if (n.k === 'note') { refs.add(`notes/${n.id}.html`); notes.push(n.id); }
}
for (const [sub, label] of [['notes', 'note'], ['files', 'file']]) {
  const d = join(dir, sub);
  if (!existsSync(d)) continue;
  for (const f of readdirSync(d)) if (!f.startsWith('.') && !refs.has(`${sub}/${f}`)) bad(`orphan ${label}: ${sub}/${f} (no node refers to it; safe to delete)`);
}
try { if (!Array.isArray(JSON.parse(readFileSync(join(dir, 'auth', 'credentials.json'), 'utf8')))) bad('auth/credentials.json is not a list'); }
catch { bad('auth/credentials.json missing or invalid'); }

console.log(`${idx.nodes.length} nodes (${notes.length} notes) checked.`);
if (problems.length) { console.log(problems.map((p) => ' - ' + p).join('\n')); process.exit(1); }
console.log('OK');
