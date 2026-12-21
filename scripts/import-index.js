#!/usr/bin/env node
// Dry-run an owner-provided local index.json export, or generate guarded local-only D1 SQL.
// Usage: node scripts/import-index.js <index.json> [--target=local-sql --out=./agent-01-import.sql]
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { normalizeArchiveIndex, serializeIndex, EMPTY_REV } from '../functions/_lib/d1.js';

function usage() {
  console.error('usage: node scripts/import-index.js <local-index.json> [--target=local-sql --out=./agent-01-import.sql]');
  process.exit(2);
}

const args = process.argv.slice(2);
const inputPath = args.find((arg) => !arg.startsWith('--'));
const target = args.find((arg) => arg.startsWith('--target='))?.slice(9) || null;
const outArg = args.find((arg) => arg.startsWith('--out='))?.slice(6) || null;
if (!inputPath || args.some((arg) => arg.startsWith('--') && !arg.startsWith('--target=') && !arg.startsWith('--out='))) usage();
if ((target === null) !== (outArg === null) || (target && target !== 'local-sql')) usage();
if (outArg && existsSync(outArg)) {
  console.error('Refusing to overwrite existing output: ' + outArg);
  process.exit(2);
}

let source;
try {
  source = JSON.parse(readFileSync(inputPath, 'utf8'));
} catch (error) {
  console.error('Cannot read a valid JSON index export: ' + error.message);
  process.exit(1);
}

let normalized;
try {
  normalized = normalizeArchiveIndex(source);
} catch (error) {
  console.error('Index validation failed: ' + error.message);
  process.exit(1);
}

const wireText = serializeIndex(normalized.nodes);
const fingerprint = createHash('sha256').update(wireText, 'utf8').digest('hex');
const counts = { note: 0, folder: 0, file: 0 };
const parents = new Map();
let roots = 0;
for (const row of normalized.rows) {
  counts[row.k]++;
  if (row.p === null) roots++;
  else parents.set(row.p, (parents.get(row.p) || 0) + 1);
}
const positionChecks = new Map();
for (const row of normalized.rows) {
  const key = row.p === null ? '<root>' : row.p;
  const expected = positionChecks.get(key) || 0;
  if (row.pos !== expected) throw new Error('Internal sibling-order verification failed');
  positionChecks.set(key, expected + 1);
}

const report = {
  status: target ? 'validated; local SQL generated' : 'dry-run; no writes generated',
  source: inputPath,
  totalNodes: normalized.rows.length,
  countsByKind: counts,
  rootNodes: roots,
  childNodes: normalized.rows.length - roots,
  parentGroups: positionChecks.size,
  missingReferences: {
    missingParents: 0,
    fileNodesMissingExtensions: 0,
    noteAndFileR2ObjectsChecked: false
  },
  orderChecks: {
    siblingPositionsContiguous: true,
    siblingOrderPreserved: true,
    crossParentInterleavingIsNotSignificant: true
  },
  importFingerprintSha256: fingerprint,
  target: target || 'none'
};

if (target === 'local-sql') {
  const quote = (value) => "'" + String(value).replaceAll("'", "''") + "'";
  const sqlValue = (value) => value === null || value === undefined ? 'NULL'
    : typeof value === 'number' ? String(value) : quote(value);
  const columns = ['id', 'p', 'k', 't', 's', 'c', 'u', 'i', 'd', 'm', 'z', 'f', 'x', 'pos'];
  const statements = [
    '-- Generated from a local export only. Never execute this file against remote or production D1.',
    '-- Apply migrations locally first, then use: npx wrangler d1 execute DB --local --file ' + outArg,
    'DROP TABLE IF EXISTS _agent01_import_guard;',
    'CREATE TEMP TABLE _agent01_import_guard (ok INTEGER NOT NULL CHECK (ok = 1));',
    "INSERT INTO _agent01_import_guard (ok) SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM nodes) AND (SELECT rev FROM archive_state WHERE id = 1) = " + quote(EMPTY_REV) + ' THEN 1 ELSE 0 END;',
    'DROP TABLE _agent01_import_guard;'
  ];
  for (const row of normalized.rows) {
    statements.push(
      'INSERT INTO nodes (' + columns.join(',') + ') VALUES (' +
      columns.map((column) => sqlValue(row[column])).join(',') + ');'
    );
  }
  statements.push(
    'UPDATE archive_state SET rev = ' + quote(createHash('sha256').update(wireText, 'utf8').digest('hex').slice(0, 32)) +
    ' WHERE id = 1 AND rev = ' + quote(EMPTY_REV) + ';'
  );
  writeFileSync(outArg, statements.join('\n') + '\n', { flag: 'wx' });
  report.sqlFile = outArg;
  report.sqlStatements = normalized.rows.length + 7;
  report.applyCommand = 'npx wrangler d1 execute DB --local --file ' + outArg;
}

console.log(JSON.stringify(report, null, 2));
