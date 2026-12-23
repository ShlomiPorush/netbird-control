import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  filterPortRows, hasPortChanges, portActionCounts, portCountText, portReviewCsv, portReviewRows, portsText,
} from '../src/lib/portReview.ts';
import {
  EMPTY_AUTOMATION, automationFormError, portRunChips, portRunSummary, siteNames, usesSites,
} from '../src/lib/automationView.ts';
import type { AutomationRun, PortPlan, PortPlanEntry } from '../src/lib/types.ts';

const entry = (patch: Partial<PortPlanEntry> = {}): PortPlanEntry => ({
  address: '203.0.113.10', ports: [80], open: [], close: [], state: 'unchanged', note: '',
  resource: { id: 'r1', name: 'Farm IP' }, networkName: 'Farm', servers: [], ...patch,
});
const plan = (patch: Partial<PortPlan> = {}): PortPlan => ({
  kind: 'ports', planId: 'p', entries: [], issues: [], removeResources: [], overLimit: false, closeUnits: 0, openUnits: 0, ...patch,
});

test('an address that opens and closes ports shows both changes with only their own servers', () => {
  const rows = portReviewRows(plan({
    entries: [entry({
      state: 'change', ports: [80, 81, 90], open: [80, 81], close: [70],
      servers: [{ id: 'vm-1', name: 'One', port: 80 }, { id: 'vm-2', name: 'Two', port: 90 }],
    })],
  }));
  assert.deepEqual(rows.map((r) => [r.action, r.count, r.servers.map((s) => s.id)]), [['openPorts', 2, ['vm-1']], ['close', 1, []]]);
  assert.equal(hasPortChanges(rows), true);
});

test('counts, order and texts of every kind of row', () => {
  const rows = portReviewRows(plan({
    entries: [
      entry(),
      entry({ state: 'alreadyOpen', ports: [1, 2] }),
      entry({ state: 'blocked', ports: [5], note: 'No network is set.' }),
      entry({ state: 'change', open: ['all'], ports: ['all'], resource: null, create: { networkId: 'n', name: 'New (203.0.113.10)' } }),
      entry({ state: 'change' }),
    ],
    issues: [{ id: 'vm-5', name: 'Five', value: '203.0.113.10:5', reason: 'No network is set.' }],
    removeResources: [{ id: 'r8', name: 'Old', address: '203.0.113.8', gone: false }, { id: 'r9', address: '203.0.113.9', gone: true }],
  }));
  assert.deepEqual(rows.map((r) => r.action), ['openAddress', 'remove', 'fix', 'update', 'alreadyOpen', 'unchanged']);
  assert.deepEqual(portActionCounts(rows), { openAddress: 1, remove: 1, fix: 1, update: 1, alreadyOpen: 2, unchanged: 1 });
  assert.deepEqual([rows[0].title, rows[0].place], ['New (203.0.113.10)', 'New resource in Farm']);
  assert.equal(rows[2].title, 'Five (vm-5)');
  assert.deepEqual(filterPortRows(rows, 'fix', '').map((r) => r.title), ['Five (vm-5)']);
  assert.deepEqual(filterPortRows(rows, null, 'OLD').map((r) => r.action), ['remove']);
});

test('a plan with only problems and open addresses has nothing to apply', () => {
  const rows = portReviewRows(plan({
    entries: [entry(), entry({ state: 'alreadyOpen' })], issues: [{ id: '', name: '', value: 'x', reason: 'bad' }],
  }));
  assert.equal(hasPortChanges(rows), false);
  assert.equal(rows[0].title, 'x');
});

test('consecutive ports are shown as a range', () => {
  assert.equal(portsText([22213, 22210, 22211, 22212, 80]), '80, 22210-22213');
  assert.equal(portCountText(['all']), 'Every Port');
  assert.equal(portCountText([80]), '1 Port');
  assert.equal(portCountText([]), '');
});

test('the CSV has a line per server and never starts a cell with a formula', () => {
  const csv = portReviewCsv(portReviewRows(plan({
    entries: [entry({ state: 'change', open: [80], servers: [{ id: 'vm-1', name: '=HYPERLINK("x")', port: 80 }] })],
  })));
  assert.match(csv, /"Open Ports","Farm IP","203\.0\.113\.10","80","Farm","vm-1","'=HYPERLINK\(""x""\)",""$/);
});

test('ports runs, sites and form errors', () => {
  assert.equal(portRunSummary({}).tone, 'warn');
  assert.deepEqual(portRunSummary({ status: 'ok' }), { text: 'No changes', tone: 'ok' });
  assert.deepEqual(portRunSummary({ status: 'warning', created: 2, error: '3 record(s) need fixing' }), { text: 'Opened 2, closed 0, updated 0 - 3 record(s) need fixing', tone: 'warn' });
  assert.match(portRunSummary({ status: 'ok', updated: 1 }).text, /updated 1$/);
  assert.equal(portRunSummary({ status: 'error', error: 'boom' }).tone, 'err');
  assert.deepEqual(portRunChips({ created: 1, disabled: 2, skipped: 3, conflicts: 4, failed: 0 } as AutomationRun).map((c) => c.label), ['1 Opened', '2 Closed', '3 Already Open', '4 Need Fixing']);
  assert.deepEqual(siteNames({ B: 'n1' }, { kind: 'ports', ok: true, sites: ['A', 'B'] }), ['A', 'B']);
  const form = { ...EMPTY_AUTOMATION, kind: 'ports' as const, name: 'Ports', endpointUrl: 'https://example.com' };
  assert.equal(automationFormError(form), 'Set the address field.');
  assert.equal(automationFormError({ ...form, addressField: 'ip' }), 'Set the port field.');
  const mapped = { ...form, addressField: 'ip', portField: 'port' };
  for (const f of [mapped, { ...form, sourceFormat: 'text' }]) assert.equal(automationFormError(f), 'Choose an Access Profile.');
  assert.equal(automationFormError({ ...mapped, profileIds: [1] }), '');
  for (const maxClosePercent of [0, 25.9]) assert.match(automationFormError({ ...mapped, profileIds: [1], maxClosePercent }), /removal limit to a whole number/);
  assert.equal(automationFormError({ ...mapped, profileIds: [1], maxClosePercent: 0, removalMode: 'none' }), '');
  assert.deepEqual([{ siteField: 'site' }, { siteField: ' ' }, { siteField: 'site', sourceFormat: 'text' }, { siteField: 'site', kind: 'addresses' as const }]
    .map((over) => usesSites({ ...mapped, ...over })), [true, false, false, false]);
});

test('a renamed resource is a change of its own', () => {
  const rows = portReviewRows(plan({
    entries: [entry({ rename: 'Web' }), entry({ rename: 'Mail', state: 'change' }), entry({ rename: 'App', state: 'change', open: [80] })],
  }));
  assert.deepEqual(rows.map((r) => r.action), ['openPorts', 'update', 'rename', 'rename', 'rename']);
  assert.equal(rows[2].note, 'New name: Web');
  assert.equal(hasPortChanges(portReviewRows(plan({ entries: [entry({ rename: 'Web' })] }))), true);
});
