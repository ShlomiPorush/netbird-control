import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withoutSettled, withQueued, type QueuedConfirm } from '../src/lib/confirmQueue.ts';

const request = (id: number): QueuedConfirm<string> => ({ id, options: `request ${id}`, resolve: () => {} });

test('a notice that arrives while a confirm is open waits behind it', () => {
  const confirm = request(1);
  const notice = request(2);
  const queue = withQueued(withQueued([], confirm), notice);
  assert.equal(queue[0], confirm);
  assert.deepEqual(withoutSettled(queue, confirm.id), [notice]);
});

test('settling the same request twice removes only that request', () => {
  const queue = withQueued(withQueued([], request(1)), request(2));
  const once = withoutSettled(queue, 1);
  assert.deepEqual(once.map((r) => r.id), [2]);
  assert.equal(withoutSettled(once, 1), once);
});

test('settling a request that is not shown leaves the queue as it is', () => {
  const queue = withQueued(withQueued([], request(1)), request(2));
  assert.equal(withoutSettled(queue, 2), queue);
  assert.deepEqual(withoutSettled([], 1), []);
});
