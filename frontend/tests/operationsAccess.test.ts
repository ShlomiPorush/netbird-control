import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leftoverText, profileDeleteMessage, profileMatches, protoPortsLabel, takesPorts } from '../src/lib/accessProfiles.ts';
import { grantsPayload, networkAccessSortKey, selectionFrom, withEditGroups } from '../src/lib/networkAccess.ts';
import type { NetworkGrant } from '../src/lib/types.ts';

test('protocol and ports read "all" unless TCP or UDP carry ports', () => {
  assert.equal(protoPortsLabel({ protocol: 'tcp', ports: ['22', '3389'] }), '22, 3389');
  assert.equal(protoPortsLabel({ protocol: 'tcp', ports: [] }), 'all');
  assert.equal(protoPortsLabel({ protocol: 'icmp', ports: ['22'] }), 'all');
  assert.equal(protoPortsLabel({ protocol: 'all', ports: ['22'] }), 'all');
  assert.equal(takesPorts('udp'), true);
  assert.equal(takesPorts('icmp'), false);
});

test('profile delete texts', () => {
  assert.equal(leftoverText([{ kind: 'group', id: 'g', name: 'Payroll' }]), "The profile was deleted. NetBird didn't confirm removing group Payroll; delete it in NetBird.");
  assert.equal(
    leftoverText([{ kind: 'group', id: 'g', name: 'A' }, { kind: 'policy', id: 'p', name: 'B' }]),
    "The profile was deleted. NetBird didn't confirm removing group A and policy B; delete them in NetBird.",
  );
  assert.match(profileDeleteMessage({ name: 'X', shared: true }), /group and policy are removed/);
  assert.match(profileDeleteMessage({ name: 'X', shared: false }), /Direct preset/);
  assert.equal(profileMatches({ name: 'Clients - ALL' }, 'clients'), true);
  assert.equal(profileMatches({ name: 'Clients' }, 'admins'), false);
});

const grants: NetworkGrant[] = [
  { id: 'e1', name: 'Editors', access: 'edit' },
  { id: 'e2', name: 'Quiet Editors', access: 'edit', policySource: false },
  { id: 'v1', name: 'Viewers', access: 'view' },
  { id: 's1', name: 'Sources', access: 'source' },
];

test('a network grant selection round-trips into the save payload', () => {
  const sel = selectionFrom(grants);
  assert.deepEqual(sel, { edit: ['e1', 'e2'], view: ['v1'], grantable: ['s1'], policySources: ['e1'] });
  assert.deepEqual(grantsPayload(sel), [
    { id: 'e1', access: 'edit', policySource: true },
    { id: 'e2', access: 'edit', policySource: false },
    { id: 'v1', access: 'view' },
    { id: 's1', access: 'source' },
  ]);
});

test('an edit group wins over view and grantable, and new edit groups become policy sources', () => {
  const sel = withEditGroups(selectionFrom(grants), ['e2', 'v1']);
  assert.deepEqual(sel.policySources, ['v1']);
  assert.deepEqual(grantsPayload({ ...sel, grantable: ['s1', 'v1'] }), [
    { id: 'e2', access: 'edit', policySource: false },
    { id: 'v1', access: 'edit', policySource: true },
    { id: 's1', access: 'source' },
  ]);
});

test('network access sorts admins-only networks by that label', () => {
  assert.equal(networkAccessSortKey(undefined), 'admins only');
  assert.equal(networkAccessSortKey(grants.slice(0, 1)), 'editors');
});
