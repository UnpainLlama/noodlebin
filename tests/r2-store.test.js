import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

globalThis.crypto ??= webcrypto;

const { commit, createBlob, readText, revOf } = await import('../functions/_lib/store.js');
const EMPTY = '{"v":1,"nodes":[\n\n]}\n';

class MockR2 {
  objects = new Map();
  sequence = 0;

  async get(key) {
    const entry = this.objects.get(key);
    if (!entry) return null;
    const value = entry.value;
    return {
      etag: entry.etag,
      httpEtag: '"' + entry.etag + '"',
      size: typeof value === 'string' ? new TextEncoder().encode(value).length : value.byteLength,
      text: async () => typeof value === 'string' ? value : new TextDecoder().decode(value),
      body: new Response(value).body,
    };
  }

  async put(key, value, options = {}) {
    const old = this.objects.get(key);
    const condition = options.onlyIf;
    if (condition?.etagMatches && (!old || old.etag !== condition.etagMatches)) return null;
    if (condition?.etagDoesNotMatch === '*' && old) return null;
    let stored = value;
    if (value instanceof ReadableStream) stored = new Uint8Array(await new Response(value).arrayBuffer());
    else if (value instanceof ArrayBuffer) stored = new Uint8Array(value);
    else if (ArrayBuffer.isView(value)) stored = new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
    const etag = String(++this.sequence);
    this.objects.set(key, { value: stored, etag });
    return { etag };
  }

  async delete(keys) {
    for (const key of Array.isArray(keys) ? keys : [keys]) this.objects.delete(key);
  }
}

test('publishes the archive index and note object to R2', async () => {
  const BUCKET = new MockR2();
  const index = '{"v":1,"nodes":[{"id":"abcdefgh1234","k":"note","t":"First note"}]}\n';
  const rev = await revOf(EMPTY);
  const result = await commit({ BUCKET }, {
    expectedRev: rev,
    put: [{ path: 'index.json', content: index }, { path: 'notes/abcdefgh1234.html', content: '<p>hello</p>' }],
  });
  assert.equal(result.rev, await revOf(index));
  assert.equal(await readText({ BUCKET }, 'index.json'), index);
  assert.equal(await readText({ BUCKET }, 'notes/abcdefgh1234.html'), '<p>hello</p>');
  assert.equal(BUCKET.objects.has('_locks/save'), false);
});

test('rejects stale saves rather than overwriting newer archive state', async () => {
  const BUCKET = new MockR2();
  const first = '{"v":1,"nodes":[]}\n';
  await commit({ BUCKET }, { expectedRev: await revOf(EMPTY), put: [{ path: 'index.json', content: first }] });
  await assert.rejects(
    commit({ BUCKET }, { expectedRev: await revOf(EMPTY), put: [{ path: 'index.json', content: '{"v":1,"nodes":[{"id":"abcdefgh","k":"note"}]}\n' }] }),
    (error) => error.status === 409,
  );
  assert.equal(await readText({ BUCKET }, 'index.json'), first);
});

test('stages uploads in R2 and moves them to the final file key on save', async () => {
  const BUCKET = new MockR2();
  const bytes = new TextEncoder().encode('test file');
  const payload = JSON.stringify({ encoding: 'base64', content: Buffer.from(bytes).toString('base64') });
  const id = await createBlob({ BUCKET }, new TextEncoder().encode(payload).buffer);
  assert.equal(BUCKET.objects.has('_staging/' + id), true);

  const index = '{"v":1,"nodes":[]}\n';
  await commit({ BUCKET }, {
    expectedRev: await revOf(EMPTY),
    put: [{ path: 'index.json', content: index }],
    blobs: [{ path: 'files/abcdefgh1234.txt', sha: id }],
  });
  assert.equal(BUCKET.objects.has('_staging/' + id), false);
  const file = await BUCKET.get('files/abcdefgh1234.txt');
  assert.equal(await file.text(), 'test file');
});
