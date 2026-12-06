import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chartTicks, expiresWithinDay, isLast24HoursRange, last24HoursRange, niceCeiling, plural } from '../src/lib/home.ts';

test('the last 24 hours start at the hour the traffic chart starts', () => {
  const now = new Date(Date.UTC(2026, 11, 4, 14, 37, 12));
  const { from, to } = last24HoursRange(now);
  assert.equal(from.getTime(), Date.UTC(2026, 11, 3, 15));
  assert.equal(to, undefined);
});

test('only the open range that starts at the chart hour counts as the last 24 hours', () => {
  const now = new Date(Date.UTC(2026, 11, 4, 14, 37));
  assert.equal(isLast24HoursRange(last24HoursRange(now), now), true);
  assert.equal(isLast24HoursRange({ from: new Date(Date.UTC(2026, 11, 3, 15)), to: now }, now), false);
  assert.equal(isLast24HoursRange({ from: new Date(Date.UTC(2026, 11, 3, 14)) }, now), false);
  assert.equal(isLast24HoursRange(undefined, now), false);
});

test('the chart axis rounds its top up to 1, 2 or 5 times a power of ten', () => {
  assert.equal(niceCeiling(0), 1);
  assert.equal(niceCeiling(1), 1);
  assert.equal(niceCeiling(7), 10);
  assert.equal(niceCeiling(10), 10);
  assert.equal(niceCeiling(11), 20);
  assert.equal(niceCeiling(180), 200);
  assert.equal(niceCeiling(201), 500);
  assert.equal(niceCeiling(4300), 5000);
});

test('the chart axis has a middle tick only when it is a whole number', () => {
  assert.deepEqual(chartTicks(0), [0, 1]);
  assert.deepEqual(chartTicks(7), [0, 5, 10]);
  assert.deepEqual(chartTicks(180), [0, 100, 200]);
});

test('a grant needs attention only while it expires within the next day', () => {
  const now = Date.UTC(2026, 11, 4, 12);
  assert.equal(expiresWithinDay(new Date(now + 3600_000).toISOString(), now), true);
  assert.equal(expiresWithinDay(new Date(now + 25 * 3600_000).toISOString(), now), false);
  assert.equal(expiresWithinDay(new Date(now - 1000).toISOString(), now), false);
});

test('counts read naturally in the singular and the plural', () => {
  assert.equal(plural(1, 'request'), '1 request');
  assert.equal(plural(3, 'request'), '3 requests');
  assert.equal(plural(2, 'proxy', 'proxies'), '2 proxies');
});
