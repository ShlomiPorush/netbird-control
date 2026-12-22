import { test } from 'node:test';
import assert from 'node:assert/strict';
import { durationPayload, splitMinutes } from '../src/lib/duration.ts';
import {
  droppedCount, durationDiffers, durationLabel, hasPendingBypass, needsSpecificPort, ownDevices, presetTargetFromParams,
  proposedMinutes, requestAccessLink, shownTargets, splitBlockedDevices, submitOutcomeMessage,
} from '../src/lib/requestAccess.ts';
import type { AccessRequest, GrantTarget, Peer } from '../src/lib/types.ts';

const NOW = Date.UTC(2026, 11, 4, 12, 0, 0);

function request(patch: Partial<AccessRequest>): AccessRequest {
  return {
    id: 1, requesterId: 'u1', requesterEmail: 'a@example.com', requesterName: 'A',
    targets: [], approvedTargets: null, reason: '', requestedMinutes: 60, approvedMinutes: null,
    kind: 'access', status: 'pending', createdAt: '2026-12-04T10:00:00Z', decidedBy: '', decidedAt: null,
    decisionNote: '', grantId: null, ...patch,
  };
}

function peer(patch: Partial<Peer>): Peer {
  return { id: 'p1', name: 'laptop', ip: '100.64.0.1', ...patch } as Peer;
}

const host: GrantTarget = { type: 'resource', id: 'r1', name: 'Host', networkId: 'n1' };
const share: GrantTarget = { type: 'network', id: 'n2', name: 'Office' };

test('a Request Access link round-trips its target through the preset parser', () => {
  const target: GrantTarget = { ...host, resourceType: 'host', access: { tcp: [9392] } };
  const params = new URLSearchParams(requestAccessLink(target).split('?')[1]);
  assert.deepEqual(presetTargetFromParams(params), target);
});

test('the preset parser ignores links without a complete, requestable target', () => {
  assert.equal(presetTargetFromParams(new URLSearchParams('type=resource&id=r1')), null);
  assert.equal(presetTargetFromParams(new URLSearchParams('type=peer&id=p1&name=Laptop')), null);
  assert.equal(presetTargetFromParams(new URLSearchParams('')), null);
  const broken = presetTargetFromParams(new URLSearchParams('type=network&id=n1&name=Office&access=%7Bbad'));
  assert.equal(broken?.access, undefined);
});

test('the proposed minutes follow the duration or the time until the chosen end', () => {
  assert.equal(proposedMinutes({ mode: 'in', minutes: 480, until: '' }, NOW), 480);
  assert.equal(proposedMinutes({ mode: 'in', minutes: 0, until: '' }, NOW), 0);
  assert.equal(proposedMinutes({ mode: 'until', minutes: 480, until: new Date(NOW + 90 * 60000).toISOString() }, NOW), 90);
  assert.equal(proposedMinutes({ mode: 'until', minutes: 480, until: new Date(NOW - 60000).toISOString() }, NOW), 0);
  assert.equal(proposedMinutes({ mode: 'until', minutes: 480, until: '' }, NOW), 0);
});

test('a duration splits into its largest whole unit', () => {
  assert.deepEqual(splitMinutes(2880), { value: 2, unit: 'd' });
  assert.deepEqual(splitMinutes(120), { value: 2, unit: 'h' });
  assert.deepEqual(splitMinutes(90), { value: 90, unit: 'm' });
  assert.equal(durationPayload({ mode: 'in', minutes: 0, until: '' }, NOW), null);
});

test('the outcome message tells apart auto-approved, partly auto-approved and reviewed requests', () => {
  assert.match(submitOutcomeMessage({ autoApproved: 1, pending: 1 }), /^Part of your request/);
  assert.match(submitOutcomeMessage({ autoApproved: 2, pending: 0 }), /^Approved automatically/);
  assert.match(submitOutcomeMessage({ autoApproved: 0, pending: 1 }), /^Request submitted/);
});

test('an approved request shows what was granted and counts the targets left out', () => {
  const approved = request({ status: 'approved', targets: [host, share], approvedTargets: [share] });
  assert.deepEqual(shownTargets(approved), [share]);
  assert.equal(droppedCount(approved), 1);
  const pending = request({ targets: [host, share], approvedTargets: [share] });
  assert.deepEqual(shownTargets(pending), [host, share]);
  assert.equal(droppedCount(pending), 0);
});

test('the duration shows the granted time once approved', () => {
  const asked = request({ requestedMinutes: 60 });
  assert.equal(durationLabel(asked), '60 min');
  assert.equal(durationDiffers(asked), false);
  const shortened = request({ status: 'approved', requestedMinutes: 60, approvedMinutes: 30 });
  assert.equal(durationLabel(shortened), '30 min');
  assert.equal(durationDiffers(shortened), true);
  const unlimited = request({ status: 'approved', requestedMinutes: 60, approvedMinutes: 0 });
  assert.equal(durationLabel(unlimited), 'Unlimited');
  assert.equal(durationLabel(request({ requestedMinutes: 0 })), '-');
});

test('viewers who see every peer only get the devices they own', () => {
  const peers = [peer({ id: 'a', owner_email: 'Me@Example.com' }), peer({ id: 'b', owner_email: 'other@example.com' })];
  assert.deepEqual(ownDevices(peers, 'me@example.com', true).map((p) => p.id), ['a']);
  assert.deepEqual(ownDevices(peers, 'me@example.com', false).map((p) => p.id), ['a', 'b']);
});

test('blocked devices split by their last connection attempt, newest first', () => {
  const minutesAgo = (m: number) => new Date(NOW - m * 60000).toISOString();
  const devices = [
    peer({ id: 'old', approval_required: true, last_seen: minutesAgo(600) }),
    peer({ id: 'recent', approval_required: true, last_seen: minutesAgo(30) }),
    peer({ id: 'login', approval_required: true, last_seen: minutesAgo(600), last_login: minutesAgo(5) }),
    peer({ id: 'bypassed', approval_required: true, force_approved: true, last_seen: minutesAgo(1) }),
    peer({ id: 'fine', last_seen: minutesAgo(1) }),
  ];
  const { recent, stale } = splitBlockedDevices(devices, NOW);
  assert.deepEqual(recent.map((p) => p.id), ['login', 'recent']);
  assert.deepEqual(stale.map((p) => p.id), ['old']);
});

test('a device has a pending bypass only while its bypass request is pending', () => {
  const device: GrantTarget = { type: 'peer', id: 'p1', name: 'laptop' };
  assert.equal(hasPendingBypass([request({ kind: 'bypass', targets: [device] })], 'p1'), true);
  assert.equal(hasPendingBypass([request({ kind: 'bypass', status: 'denied', targets: [device] })], 'p1'), false);
  assert.equal(hasPendingBypass([request({ kind: 'access', targets: [device] })], 'p1'), false);
});

test('granting one port of a host does not count its other requested port as granted', () => {
  const port = (n: string): GrantTarget => ({ type: 'resource', id: 'r1', name: `Host ${n}`, access: { tcp: [n] } });
  const r = request({ status: 'approved', targets: [port('80'), port('81')], approvedTargets: [port('80')] });
  assert.equal(droppedCount(r), 1);
});

test('a linked resource needs a port when only its ports are offered', () => {
  const linked: GrantTarget = { type: 'resource', id: 'r1', name: 'Shared Host' };
  const port = { ...linked, access: { tcp: ['80'] } };
  assert.equal(needsSpecificPort(linked, [port]), true);
  assert.equal(needsSpecificPort(linked, [linked, port]), false);
  assert.equal(needsSpecificPort(linked, []), false);
  assert.equal(needsSpecificPort(port, [port]), false);
  assert.equal(needsSpecificPort(null, [port]), false);
});
