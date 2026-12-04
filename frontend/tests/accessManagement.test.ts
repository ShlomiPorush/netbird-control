import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  accessPages, accessSummary, addUniqueTarget, bypassDurationOptions, capLabel, customAccessSpec, daysLabel,
  droppedTargets, durationText, grantIsUrgent, grantTimeLeftSortValue, hoursToMinutes, initialBypassMinutes,
  legacyAccessPath, minutesToHours, recurringDeleteMessage, recurringStatusSortKey, removeAt, removedTargets,
  requestForDiffers, requestForSortValue, requestForText, requestMatches, requestsTabs, requestTypeLabel,
  scheduleLabel, scheduleSortKey, setEnabledAt, timeLeftText, upsertAt, type AccessViewer,
} from '../src/lib/accessManagement.ts';
import type { AccessRequest, GrantTarget } from '../src/lib/types.ts';

const NOW = Date.UTC(2026, 11, 4, 12, 0, 0);

const admin: AccessViewer = { restricted: false, canApprove: true, canManageTemp: true, canCheckAccess: true, inTenant: false };
const approver: AccessViewer = { restricted: true, canApprove: true, canManageTemp: false, canCheckAccess: false, inTenant: false };
const tempManager: AccessViewer = { restricted: true, canApprove: false, canManageTemp: true, canCheckAccess: true, inTenant: false };
const tenantSupport: AccessViewer = { restricted: true, canApprove: false, canManageTemp: false, canCheckAccess: true, inTenant: true };
const nobody: AccessViewer = { restricted: true, canApprove: false, canManageTemp: false, canCheckAccess: false, inTenant: false };

function request(patch: Partial<AccessRequest>): AccessRequest {
  return {
    id: 1, requesterId: 'u1', requesterEmail: 'ann@example.com', requesterName: 'Ann',
    targets: [], approvedTargets: null, reason: '', requestedMinutes: 60, approvedMinutes: null,
    kind: 'access', status: 'pending', createdAt: '2026-12-04T10:00:00Z', decidedBy: '', decidedAt: null,
    decisionNote: '', grantId: null, ...patch,
  } as AccessRequest;
}

const host: GrantTarget = { type: 'resource', id: 'r1', name: 'Host', networkId: 'n1' };
const office: GrantTarget = { type: 'network', id: 'n2', name: 'Office' };

test('each viewer sees the access pages its rights unlock, in order', () => {
  assert.deepEqual(accessPages(admin), ['requests', 'grants', 'review', 'check']);
  assert.deepEqual(accessPages(approver), ['requests']);
  assert.deepEqual(accessPages(tempManager), ['grants', 'check']);
  assert.deepEqual(accessPages(nobody), []);
});

test('tenant mode hides Access Requests and keeps the other pages by their rules', () => {
  assert.deepEqual(accessPages({ ...admin, inTenant: true }), ['grants', 'review', 'check']);
  assert.deepEqual(accessPages(tenantSupport), ['check']);
  assert.deepEqual(accessPages({ ...approver, inTenant: true }), []);
});

test('the old hub address opens the first page the viewer may see', () => {
  assert.equal(legacyAccessPath('', accessPages(admin)), '/access/requests');
  assert.equal(legacyAccessPath('', accessPages(tempManager)), '/access/temporary');
  assert.equal(legacyAccessPath('', accessPages(tenantSupport)), '/access/check');
  assert.equal(legacyAccessPath('', accessPages(nobody)), '/');
});

test('old section links open their page and keep the other query parameters', () => {
  const all = accessPages(admin);
  assert.equal(legacyAccessPath('?section=requests', all), '/access/requests');
  assert.equal(legacyAccessPath('?section=grants&tab=recurring', all), '/access/temporary?tab=recurring');
  assert.equal(legacyAccessPath('?section=review', all), '/access/review');
  assert.equal(
    legacyAccessPath('?section=check&mode=who&target=resource%3Ar1&protocol=tcp&port=443', all),
    '/access/check?mode=who&target=resource%3Ar1&protocol=tcp&port=443',
  );
  assert.equal(legacyAccessPath('?section=check&user=u%2F1', all), '/access/check?user=u%2F1');
});

test('an unknown or forbidden section falls back to the first allowed page', () => {
  assert.equal(legacyAccessPath('?section=nope', accessPages(admin)), '/access/requests');
  assert.equal(legacyAccessPath('?section=review&tab=auto', accessPages(approver)), '/access/requests?tab=auto');
  assert.equal(legacyAccessPath('?section=requests', accessPages(nobody)), '/');
});

test('the old standalone pages name their section explicitly', () => {
  assert.equal(legacyAccessPath('?tab=recurring', accessPages(admin), 'grants'), '/access/temporary?tab=recurring');
  assert.equal(legacyAccessPath('', accessPages(admin), 'review'), '/access/review');
  assert.equal(legacyAccessPath('', accessPages(tempManager), 'requests'), '/access/temporary');
});

test('only admins get the Auto-Approval tab', () => {
  assert.deepEqual(requestsTabs(true), ['requests', 'auto']);
  assert.deepEqual(requestsTabs(false), ['requests']);
});

test('durations fold into days and hours', () => {
  assert.equal(durationText(90), '90 min');
  assert.equal(durationText(60), '1 hour');
  assert.equal(durationText(480), '8 hours');
  assert.equal(durationText(1440), '1 day');
  assert.equal(durationText(4320), '3 days');
});

test('the For column shows the granted duration and whether it differs from the request', () => {
  const pending = request({ requestedMinutes: 480 });
  assert.equal(requestForText(pending), '8 hours');
  assert.equal(requestForDiffers(pending), false);
  assert.equal(requestForSortValue(pending), 480);

  const shorter = request({ status: 'approved', requestedMinutes: 480, approvedMinutes: 60 });
  assert.equal(requestForText(shorter), '1 hour');
  assert.equal(requestForDiffers(shorter), true);

  const unlimited = request({ status: 'approved', kind: 'bypass', requestedMinutes: 0, approvedMinutes: 0 });
  assert.equal(requestForText(unlimited), 'Unlimited');
  assert.equal(requestForDiffers(unlimited), false);
  assert.equal(requestForSortValue(unlimited), Number.MAX_SAFE_INTEGER);

  assert.equal(requestForText(request({ requestedMinutes: 0 })), '-');
});

test('request types name bypass extensions', () => {
  assert.equal(requestTypeLabel({ kind: 'access' }), 'Access');
  assert.equal(requestTypeLabel({ kind: 'bypass' }), 'Bypass');
  assert.equal(requestTypeLabel({ kind: 'bypass', extendBypass: true }), 'Bypass Extension');
});

test('the request search covers requester, email, reason and target names', () => {
  const r = request({ requesterName: 'Ann Lee', reason: 'Quarter close', targets: [host] });
  assert.equal(requestMatches(r, ''), true);
  assert.equal(requestMatches(r, 'ann'), true);
  assert.equal(requestMatches(r, 'EXAMPLE.COM'), true);
  assert.equal(requestMatches(r, 'quarter'), true);
  assert.equal(requestMatches(r, 'host'), true);
  assert.equal(requestMatches(r, 'office'), false);
});

test('bypass durations add the requested length when it is not a preset and drop Unlimited for a temporary device', () => {
  const values = (o: { value: string }[]) => o.map((x) => x.value);
  assert.deepEqual(values(bypassDurationOptions(480, false)), ['60', '240', '480', '1440', '4320', '0']);
  const odd = bypassDurationOptions(90, false);
  assert.deepEqual(odd[0], { value: '90', label: 'As Requested (90 min)' });
  assert.deepEqual(values(bypassDurationOptions(480, true)), ['60', '240', '480', '1440', '4320']);
  assert.equal(initialBypassMinutes(0), 1440);
  assert.equal(initialBypassMinutes(90), 90);
});

test('removed and dropped targets compare by type and id', () => {
  assert.deepEqual(removedTargets([host, office], [office]), [host]);
  assert.deepEqual(removedTargets([host], [{ ...host, name: 'Renamed' }]), []);
  const approved = request({ status: 'approved', targets: [host, office], approvedTargets: [office] });
  assert.deepEqual(droppedTargets(approved), [host]);
  assert.deepEqual(droppedTargets(request({ targets: [host], approvedTargets: [] })), []);
});

test('a target is added once per access scope', () => {
  const tcp: GrantTarget = { ...host, access: { tcp: ['443'] } };
  const once = addUniqueTarget([host], tcp);
  assert.equal(once.length, 2);
  assert.equal(addUniqueTarget(once, { ...host }).length, 2);
  assert.equal(addUniqueTarget(once, { ...tcp }).length, 2);
});

test('time left counts down and turns urgent under an hour', () => {
  const at = (ms: number) => new Date(NOW + ms).toISOString();
  assert.equal(timeLeftText(at(2 * 86400_000 + 3 * 3600_000), NOW), '2d 3h left');
  assert.equal(timeLeftText(at(3 * 3600_000 + 5 * 60_000), NOW), '3h 5m left');
  assert.equal(timeLeftText(at(10 * 60_000), NOW), '10m left');
  assert.equal(timeLeftText(at(20_000), NOW), '<1m left');
  assert.equal(timeLeftText(at(-1000), NOW), 'expired');
  assert.equal(timeLeftText('not a date', NOW), '-');
  assert.equal(grantIsUrgent({ status: 'active', expiresAt: at(30 * 60_000) }, NOW), true);
  assert.equal(grantIsUrgent({ status: 'active', expiresAt: at(2 * 3600_000) }, NOW), false);
  assert.equal(grantIsUrgent({ status: 'expired', expiresAt: at(30 * 60_000) }, NOW), false);
  assert.equal(grantTimeLeftSortValue({ status: 'revoked', expiresAt: at(1000) }), 0);
});

test('schedules read as day ranges and times', () => {
  assert.equal(daysLabel([0, 1, 2, 3, 4]), 'Sun-Thu');
  assert.equal(daysLabel([0, 1, 2, 3, 4, 5, 6]), 'Every Day');
  assert.equal(daysLabel([1, 3]), 'Mon, Wed');
  assert.equal(daysLabel([2, 1]), 'Mon, Tue');
  assert.equal(scheduleLabel({ days: [4, 0, 1, 2, 3], startTime: '09:00', endTime: '17:00' }), 'Sun-Thu · 09:00-17:00');
  assert.equal(scheduleSortKey({ days: [3, 1], startTime: '08:00' }), '1-08:00');
  assert.ok(recurringStatusSortKey({ enabled: true, activeGrantId: 4 }) < recurringStatusSortKey({ enabled: true, activeGrantId: null }));
  assert.ok(recurringStatusSortKey({ enabled: true, activeGrantId: null }) < recurringStatusSortKey({ enabled: false, activeGrantId: null }));
});

test('deleting a recurring rule says whether an active window is revoked', () => {
  assert.match(recurringDeleteMessage({ userLabel: 'Ann', activeGrantId: 3 }), /active window is revoked/);
  assert.match(recurringDeleteMessage({ userLabel: 'Ann', activeGrantId: null }), /Future windows/);
});

test('auto-approval caps and hours convert both ways', () => {
  assert.equal(capLabel(0), 'As Requested');
  assert.equal(capLabel(1440), '1 day');
  assert.equal(capLabel(2880), '2 days');
  assert.equal(capLabel(480), '8h');
  assert.equal(capLabel(90), '90m');
  assert.equal(hoursToMinutes(''), 0);
  assert.equal(hoursToMinutes('1.5'), 90);
  assert.equal(hoursToMinutes('.'), 0);
  assert.equal(minutesToHours(0), '');
  assert.equal(minutesToHours(90), '1.5');
});

test('custom granted access needs a protocol and keeps empty port lists as all ports', () => {
  const off = { tcpOn: false, tcpPorts: ['22'], udpOn: false, udpPorts: [], icmpOn: false };
  assert.equal(customAccessSpec(off), null);
  assert.deepEqual(customAccessSpec({ ...off, tcpOn: true }), { tcp: ['22'] });
  assert.deepEqual(customAccessSpec({ ...off, udpOn: true, icmpOn: true }), { udp: [], icmp: true });
  assert.equal(accessSummary(null), '');
  assert.equal(accessSummary({ tcp: ['80', '443'], udp: [], icmp: true }), 'TCP: 80, 443 · UDP: all · Ping');
});

test('config list edits keep the other entries and their fields', () => {
  const list = [{ id: 'a', enabled: true }, { id: 'b', enabled: false }];
  assert.deepEqual(upsertAt(list, 'new', { id: 'c', enabled: true }).map((x) => x.id), ['a', 'b', 'c']);
  assert.deepEqual(upsertAt(list, 1, { id: 'b', enabled: true }), [{ id: 'a', enabled: true }, { id: 'b', enabled: true }]);
  assert.deepEqual(removeAt(list, 0), [{ id: 'b', enabled: false }]);
  assert.deepEqual(setEnabledAt(list, 0, false), [{ id: 'a', enabled: false }, { id: 'b', enabled: false }]);
});
