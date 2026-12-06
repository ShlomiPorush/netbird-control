import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  reviewItemMatches, reviewKindOptions, reviewKindRank, revokeMessage, roundProgress, sortReviewItems,
} from '../src/lib/accessReview.ts';
import type { RecertItem } from '../src/lib/types.ts';

function item(id: number, kind: string, extra: Partial<RecertItem> = {}): RecertItem {
  return { id, kind, kindLabel: `Label ${kind}`, label: `Item ${id}`, info: '', status: 'pending', decidedBy: '', decidedAt: null, ...extra };
}

test('review items list security-heavy kinds first and keep server order within a kind', () => {
  const sorted = sortReviewItems([item(1, 'recurring'), item(2, 'perm_user'), item(3, 'bypass'), item(4, 'perm_user'), item(5, 'future_kind')]);
  assert.deepEqual(sorted.map((i) => i.id), [3, 2, 4, 1, 5]);
  assert.equal(reviewKindRank('future_kind'), reviewKindRank('another_unknown'));
});

test('the type filter offers each kind present once, in review order, with its server label', () => {
  const opts = reviewKindOptions([item(1, 'recurring'), item(2, 'bypass'), item(3, 'recurring')]);
  assert.deepEqual(opts, [{ value: 'bypass', label: 'Label bypass' }, { value: 'recurring', label: 'Label recurring' }]);
});

test('the revoke confirmation names the item and what revoking does', () => {
  assert.match(revokeMessage({ kind: 'bypass', label: 'Laptop-7' }), /^Revoke "Laptop-7"\? The compliance bypass is removed/);
  assert.equal(revokeMessage({ kind: 'future_kind', label: 'X' }), 'Revoke "X"?');
});

test('round progress counts decided items and flags a passed due date', () => {
  const now = Date.UTC(2026, 11, 4);
  const items = [item(1, 'bypass', { status: 'kept' }), item(2, 'bypass', { status: 'revoked' }), item(3, 'bypass')];
  assert.deepEqual(roundProgress({ dueAt: '2026-12-01T00:00:00Z', items }, now), { total: 3, decided: 2, percent: 67, overdue: true });
  assert.deepEqual(roundProgress({ dueAt: '2026-12-10T00:00:00Z', items: [] }, now), { total: 0, decided: 0, percent: 0, overdue: false });
});

test('review search matches the label, details, type and reviewer', () => {
  const it = item(1, 'perm_user', { info: 'Grants troubleshoot.all', decidedBy: 'dana@example.com' });
  assert.ok(reviewItemMatches(it, 'TROUBLESHOOT'));
  assert.ok(reviewItemMatches(it, 'dana'));
  assert.ok(reviewItemMatches(it, 'label perm'));
  assert.ok(!reviewItemMatches(it, 'nothing-like-this'));
});
