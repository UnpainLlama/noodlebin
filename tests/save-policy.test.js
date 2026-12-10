import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaveScheduler } from '../public/js/save-policy.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('coalesces multiple edits into one automatic save', async () => {
  let calls = 0;
  const scheduler = createSaveScheduler(() => { calls++; }, 25);
  scheduler.schedule();
  await wait(12);
  scheduler.schedule();
  await wait(35);
  assert.equal(calls, 1);
});

test('cancel prevents a queued automatic save when an immediate save starts', async () => {
  let calls = 0;
  const scheduler = createSaveScheduler(() => { calls++; }, 25);
  scheduler.schedule();
  scheduler.cancel();
  await wait(35);
  assert.equal(calls, 0);
});

test('a later edit can schedule a new save after cancellation', async () => {
  let calls = 0;
  const scheduler = createSaveScheduler(() => { calls++; }, 25);
  scheduler.schedule();
  scheduler.cancel();
  scheduler.schedule();
  await wait(35);
  assert.equal(calls, 1);
});
