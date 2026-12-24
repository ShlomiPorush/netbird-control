import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_AUTOMATION, addressSuggestions, automationFormError, automationPayload, buildSteps, dryRunCsv, dryRunFileName, dryRunNoChanges,
  deleteChoices, dryRunRows, intervalMinutes, liveProfileIds, relTime, runChips, runSummary, scheduleLabel, sourceSettings, splitInterval, statusSortKey, testBanner, toInput,
} from '../src/lib/automationView.ts';
import {
  buildFinding, categoryCounts, compareDetail, findingMatches, ignoredFindings, isUnlisted, reportFindings,
} from '../src/lib/cleanupView.ts';
import type { AccessProfile, Automation, AutomationRun, CleanupReport, DryRunAction, DryRunResult } from '../src/lib/types.ts';

const automation = (patch: Partial<Automation> = {}): Automation => ({
  id: 7, kind: 'addresses', siteNetworks: {}, maxClosePercent: 20, name: 'CMDB', enabled: true, endpointUrl: 'https://api.example.com/hosts', authType: 'bearer', authHeader: '', hasSecret: true,
  sourceFormat: 'json', namePrefix: '', itemsPath: 'data', addressField: 'ip', nameField: 'host', descriptionField: '', portField: '', siteField: '',
  networkId: 'net1', profileIds: [1, 2], intervalMinutes: 120, waitMinutes: 1, removalMode: 'disable',
  lastRunAt: null, lastStatus: '', lastError: '', ...patch,
});

const action = (a: string, patch: Partial<DryRunAction> = {}): DryRunAction => ({ action: a, name: `n-${a}`, address: '10.0.0.1', note: '', ...patch });

const dryResult = (patch: Partial<DryRunResult> = {}): DryRunResult => ({
  ok: true, itemsFound: 3, validCount: 3, managed: 2, emptySource: false, removing: 0, removable: 2, overLimit: false, updating: 0, firstUpdate: false, planId: 'p', summary: {}, actions: [], ...patch,
});

test('editing an integration never prefills the stored secret', () => {
  const input = toInput(automation());
  assert.equal(input.secret, '');
  assert.equal(input.authType, 'bearer');
  assert.deepEqual(input.profileIds, [1, 2]);
  assert.equal(EMPTY_AUTOMATION.secret, '');
});

test('a source test stays valid only while the settings it read the source with are the same', () => {
  const input = toInput(automation());
  const before = sourceSettings(input);
  assert.equal(sourceSettings({ ...input, name: 'Other', removalMode: 'none' }), before);
  for (const patch of [{ itemsPath: 'x' }, { siteField: 'site' }, { networkId: 'net2' }, { sourceFormat: 'text' }, { endpointUrl: 'https://other.example.com' }]) {
    assert.notEqual(sourceSettings({ ...input, ...patch }), before);
  }
});

test('the run interval round-trips through value and unit', () => {
  assert.deepEqual(splitInterval(2880), { value: 2, unit: 'd' });
  assert.deepEqual(splitInterval(120), { value: 2, unit: 'h' });
  assert.deepEqual(splitInterval(45), { value: 45, unit: 'm' });
  assert.deepEqual(splitInterval(0), { value: 0, unit: 'm' });
  assert.equal(intervalMinutes(3, 'h'), 180);
  assert.equal(intervalMinutes(-2, 'd'), 0);
  assert.equal(intervalMinutes(1.6, 'm'), 2);
});

test('deleted profiles are dropped only when the profile list is current', () => {
  const profiles = [{ id: 1 }] as AccessProfile[];
  assert.deepEqual(liveProfileIds([1, 2], profiles), [1]);
  assert.deepEqual(liveProfileIds([1, 2], null), [1, 2]);
  const payload = automationPayload(toInput(automation()), [1], 4, 'h');
  assert.deepEqual(payload.profileIds, [1]);
  assert.equal(payload.intervalMinutes, 240);
  assert.deepEqual(automationPayload({ ...toInput(automation()), kind: 'ports' }, [1, 2], 4, 'h').profileIds, [1]);
  assert.equal(automationPayload({ ...toInput(automation()), removalMode: 'none', maxClosePercent: 0 }, [], 4, 'h').maxClosePercent, 20);
});

test('integration form errors match the old page', () => {
  assert.equal(automationFormError({ ...toInput(automation()), name: ' ' }), 'Name is required.');
  assert.equal(automationFormError({ ...toInput(automation()), endpointUrl: '' }), 'Endpoint URL is required.');
  assert.equal(automationFormError({ ...toInput(automation()), networkId: '' }), 'Choose a target network.');
  assert.equal(automationFormError({ ...toInput(automation()), addressField: ' ' }), 'Set the address field.');
  assert.equal(automationFormError({ ...toInput(automation()), sourceFormat: 'text', addressField: '' }), '');
  for (const waitMinutes of [0, -1, 1.5, NaN]) assert.match(automationFormError({ ...toInput(automation()), waitMinutes }), /wait for another sync/);
});

test('sync now summary text and tone', () => {
  assert.equal(runSummary({ skipped: true }).tone, 'warn');
  assert.deepEqual(runSummary({ status: 'error', error: 'boom' }), { text: 'Error: boom', tone: 'err' });
  assert.deepEqual(runSummary({ status: 'ok', created: 2 }), {
    text: 'Created 2, adopted 0, updated 0, disabled 0, conflicts 0, blocked 0, failed 0', tone: 'ok',
  });
  assert.equal(runSummary({ status: 'ok', failed: 1, profiled: 3 }).tone, 'warn');
  assert.match(runSummary({ status: 'ok', profiled: 3 }).text, /, profiled 3$/);
  assert.deepEqual(runSummary({ status: 'warning', error: 'below floor' }).tone, 'warn');
  assert.match(runSummary({ status: 'warning', error: 'below floor' }).text, / - below floor$/);
});

test('labels for schedule, last run, status sort and run chips', () => {
  assert.equal(scheduleLabel(0), 'Manual');
  assert.equal(scheduleLabel(1440), 'Every 1d');
  assert.equal(scheduleLabel(90), 'Every 90m');
  const now = Date.parse('2026-01-02T00:00:00Z');
  assert.equal(relTime(null, now), 'never');
  assert.equal(relTime('2026-01-01T23:59:30Z', now), '30s ago');
  assert.equal(relTime('2026-01-01T00:00:00Z', now), '1d ago');
  assert.equal(relTime('bad', now), '-');
  assert.ok(statusSortKey(automation({ enabled: true, lastStatus: 'error' })) < statusSortKey(automation({ enabled: false, lastStatus: 'ok' })));
  const run = { created: 1, adopted: 0, updated: 2, disabled: 0, skipped: 0, conflicts: 0, blocked: 0, failed: 1 } as AutomationRun;
  assert.deepEqual(runChips(run).map((c) => c.label), ['1 Created', '2 Updated', '1 Failed']);
});

test('a delete always offers both choices, and shows how many resources it deletes before it can be picked', () => {
  assert.deepEqual(deleteChoices('ports', undefined).map((c) => [c.value, c.ready]), [['keep', true], ['delete', true]]);
  assert.deepEqual(deleteChoices('addresses', undefined).map((c) => [c.value, c.ready]), [['keep', true], ['delete', false]]);
  const [, remove] = deleteChoices('addresses', 0);
  assert.deepEqual([remove.ready, remove.text.startsWith('Delete the resources (0). ')], [true, true]);
});

test('in sync means that nothing would be written', () => {
  assert.equal(dryRunNoChanges(dryResult({ summary: { unchanged: 5, delete: 4 } })), false);
  assert.equal(dryRunNoChanges(dryResult({ summary: { unchanged: 5, keep: 1, delete: 0 } })), true);
  assert.equal(dryRunNoChanges(dryResult({ emptySource: true, summary: { unchanged: 5 } })), false);
  assert.equal(dryRunNoChanges(dryResult({ detaching: 1, summary: { unchanged: 5, keep: 1 } })), false);
});

test('dry run rows are ordered by action and filtered by action and text', () => {
  const result = dryResult({ actions: [action('unchanged'), action('delete', { note: 'gone from source' }), action('create')] });
  assert.deepEqual(dryRunRows(result, null, '').map((a) => a.action), ['create', 'delete', 'unchanged']);
  assert.deepEqual(dryRunRows(result, 'delete', '').map((a) => a.action), ['delete']);
  assert.deepEqual(dryRunRows(result, null, 'GONE').map((a) => a.action), ['delete']);
});

test('dry run CSV keeps the old header, quoting and file name', () => {
  const csv = dryRunCsv(dryResult({
    actions: [action('disable', { name: 'db "1"', current: { id: 'r1', name: 'db', address: '10.0.0.1', enabled: false } })],
  }));
  assert.ok(csv.startsWith('﻿Action,Name,Address,Description,Current Name,Current Address,Current State,Note\r\n'));
  assert.match(csv, /"Disable","db ""1""","10.0.0.1","","db","10.0.0.1","disabled",""$/);
  assert.equal(dryRunFileName('CMDB hosts/prod', new Date('2026-03-04T10:00:00Z')), 'dry-run-CMDB_hosts_prod-2026-03-04.csv');
});

test('connection report steps, banner and address tips', () => {
  const failed = { error: 'not json', stage: 'parse', httpStatus: 200 };
  assert.deepEqual(buildSteps(failed).map((s) => s.status), ['ok', 'fail', 'skip', 'skip']);
  assert.equal(testBanner(failed).tone, 'error');
  const warned = { valid: 5, invalid: 1, blocked: 1, itemsFound: 7 };
  assert.deepEqual(buildSteps(warned).map((s) => s.status), ['ok', 'ok', 'ok', 'warn']);
  assert.deepEqual(testBanner(warned), { tone: 'warning', title: 'Connected - a few things need attention', sub: '4 address(es) ready to sync · 1 blocked' });
  assert.equal(testBanner({ valid: 2 }).tone, 'success');
  assert.equal(testBanner({ valid: 2, duplicateAddresses: 1 }).tone, 'warning');
  assert.deepEqual(addressSuggestions({ valid: 0, availableFields: ['name', 'ip_addr', 'hostname', 'id'] }), ['ip_addr', 'hostname']);
  assert.deepEqual(addressSuggestions({ valid: 3, availableFields: ['ip'] }), []);
});

test('cleanup findings, counts, search and detail sort', () => {
  const report: CleanupReport = {
    orphanedPolicies: [{ id: 'p1', name: 'Old', enabled: false, missing: [{ kind: 'group', id: 'g' }, { kind: 'group', id: 'h' }] }],
    ineffectivePolicies: [],
    emptyGroups: [{ id: 'g 2', name: 'Empty', issued: 'integration' }],
    unreachableResources: [{ id: 'r1', name: 'db', address: '10.0.0.5', networkId: '', network: '' }],
    stalePeers: [
      { id: 'pe1', name: 'laptop', os: '', kind: 'server', owner: 'dana', lastSeen: '2026-01-01', days: 40 },
      { id: 'pe2', name: 'phone', os: '', kind: '', owner: '', lastSeen: '2026-01-01', days: 90 },
    ],
    ignored: [{ category: 'empty-group', id: 'g9', name: 'Kept', issued: '' }],
    staleDays: 30, scannedAt: '2026-01-02',
  };
  const fmt = (iso: string) => `at ${iso}`;
  const findings = reportFindings(report, fmt);
  assert.equal(findings[0].detail, 'References 2 deleted groups - policy is disabled');
  assert.equal(findings[1].link, '/groups/g%202');
  assert.match(findings[1].detail, /synced from your identity provider, delete it there$/);
  assert.equal(findings[2].link, undefined);
  assert.equal(findings[3].detail, 'Last seen 40 days ago (at 2026-01-01) · dana · server');
  assert.deepEqual(categoryCounts(findings), { 'orphaned-policy': 1, 'empty-group': 1, 'unreachable-resource': 1, 'stale-peer': 2 });
  assert.equal(findingMatches(findings[2], 'NOBODY'), true);
  assert.equal(findingMatches(findings[2], 'laptop'), false);
  const sorted = [...findings].sort(compareDetail).map((f) => f.id);
  assert.deepEqual(sorted.slice(0, 2), ['pe2', 'pe1']);
  const ip = (detail: string) => ({ ...findings[2], detail });
  assert.deepEqual([ip('10.0.0.10'), ip('10.0.0.2')].sort(compareDetail).map((f) => f.detail), ['10.0.0.2', '10.0.0.10']);
  assert.deepEqual(ignoredFindings(report, fmt).map((f) => f.key), ['g:g9']);
  assert.equal(buildFinding('ineffective-policy', { id: 'x', name: 'y', reason: 'no peers' }, fmt).detail, 'Grants nothing: no peers');
  assert.equal(isUnlisted('empty-group', true), true);
  assert.equal(isUnlisted('stale-peer', true), false);
  assert.equal(isUnlisted('empty-group', false), false);
});
