import test from 'node:test';
import assert from 'node:assert/strict';

const { imageDownloadDetails } = await import('../public/js/viewers.js');

test('downloads an embedded note image with a safe filename and inferred extension', () => {
  const src = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const result = imageDownloadDetails(src, 'my holiday/photo');
  assert.deepEqual(result, { href: src, filename: 'my holiday_photo.jpg' });
});

test('forces private R2 image URLs into attachment mode and preserves the name', () => {
  const result = imageDownloadDetails('/api/files/abcdefgh1234.png?name=chart.png', 'note image');
  assert.equal(result.filename, 'chart.png');
  const url = new URL(result.href, 'https://noodlebin.invalid');
  assert.equal(url.pathname, '/api/files/abcdefgh1234.png');
  assert.equal(url.searchParams.get('dl'), '1');
  assert.equal(url.searchParams.get('name'), 'chart.png');
});

test('sanitizes private image filenames and rejects external or unsupported sources', () => {
  const result = imageDownloadDetails('/api/files/abcdefgh1234.webp?name=../../unsafe.webp', 'fallback');
  assert.equal(result.filename, '.._.._unsafe.webp');
  assert.equal(imageDownloadDetails('https://example.com/photo.png', 'photo'), null);
  assert.equal(imageDownloadDetails('/api/files/abcdefgh1234.svg', 'vector'), null);
  assert.equal(imageDownloadDetails('not-an-image', 'image'), null);
});
