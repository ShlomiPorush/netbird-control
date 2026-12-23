import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordHostname } from '../src/lib/dnsRecords.ts';

test('a record at the zone apex has an empty hostname', () => {
  assert.equal(recordHostname('office.internal', 'office.internal'), '');
});

test('only the zone suffix is removed from a record name', () => {
  assert.equal(recordHostname('api.internal.dev.internal', 'internal'), 'api.internal.dev');
  assert.equal(recordHostname('printer.lab.internal', 'lab.internal'), 'printer');
  assert.equal(recordHostname('*.lab.internal', 'lab.internal'), '*');
});

test('a name outside the zone is kept whole', () => {
  assert.equal(recordHostname('other.example.com', 'lab.internal'), 'other.example.com');
});
