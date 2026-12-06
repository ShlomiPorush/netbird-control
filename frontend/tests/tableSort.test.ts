import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flipSortDirection, leadingSort, sortByColumn } from '../src/lib/tableSort.ts';

const OPTIONS = [{ id: 'name', label: 'Tenant' }, { id: 'peers', label: 'Peers' }];

test('the phone sort select shows the column and direction the table sorts by', () => {
  assert.deepEqual(leadingSort([{ id: 'peers', desc: true }], OPTIONS), { id: 'peers', desc: true });
  assert.deepEqual(leadingSort([{ id: 'gone', desc: true }], OPTIONS), { id: 'name', desc: false });
  assert.deepEqual(leadingSort([], OPTIONS), { id: 'name', desc: false });
});

test('the phone sort select sets the same sorting state the column headers set', () => {
  assert.deepEqual(sortByColumn('peers'), [{ id: 'peers', desc: false }]);
  assert.deepEqual(flipSortDirection([{ id: 'peers', desc: false }], OPTIONS), [{ id: 'peers', desc: true }]);
  assert.deepEqual(flipSortDirection([{ id: 'peers', desc: true }], OPTIONS), [{ id: 'peers', desc: false }]);
  assert.deepEqual(flipSortDirection([], OPTIONS), [{ id: 'name', desc: true }]);
});
