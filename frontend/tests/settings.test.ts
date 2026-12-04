import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptedSection, activeSection, addTag, approvalsPayload, autoUpdateFromVersion, autoUpdateState, defaultSection, delegationActive,
  durationParts, edrDays, emailList, eventsConfirmText, freeOs, generalDirty, generalPayload, hostnameCollisionOption,
  hostnameCollisionValue, insertToken, isTenantEndpoint, jwtClaim, mergeSelection, mfaPatch, movedSettingsTab, nonNegative,
  notifEndpoint, permissionsPayload, resolvedIds, retentionHint, retentionWarn, sessionExpiryPatch, silenceDraft, smtpPayload,
  telegramPayload, telegramTopicNames, toggleDay, trafficEventsPatch, typedSecret, visibleSections, workEndOption, workEndValue,
} from '../src/lib/settingsView.ts';
import type { AppConfig, FeaturePermUser } from '../src/lib/types.ts';

test('a tenant only reaches its four sections and opens on Webhook', () => {
  assert.deepEqual(visibleSections(true, true), ['netbird-settings', 'webhook', 'telegram', 'retention']);
  assert.equal(defaultSection(true), 'webhook');
  assert.equal(acceptedSection('smtp', true), null);
  assert.equal(acceptedSection('telegram', true), 'telegram');
});

test('the main account opens on General and shows Tenant Defaults only on MSP accounts', () => {
  assert.equal(defaultSection(false), 'general');
  assert.ok(!visibleSections(false, false).includes('tenant-defaults'));
  assert.ok(visibleSections(false, true).includes('tenant-defaults'));
  assert.equal(visibleSections(false, true).length, 14);
});

test('an unknown tab is ignored and a hidden section falls back to the first visible one', () => {
  assert.equal(acceptedSection('nope', false), null);
  assert.equal(acceptedSection(null, false), null);
  assert.equal(activeSection('tenant-defaults', false, false), 'general');
  assert.equal(activeSection('tenant-defaults', false, true), 'tenant-defaults');
});

test('tabs that moved to Operations are recognized for redirect', () => {
  for (const tab of ['access', 'profiles', 'blocklist', 'filtering']) assert.equal(movedSettingsTab(tab), tab);
  assert.equal(movedSettingsTab('general'), null);
  assert.equal(movedSettingsTab(null), null);
});

test('a blank or whitespace secret is never sent', () => {
  assert.equal(typedSecret(''), undefined);
  assert.equal(typedSecret('   '), undefined);
  assert.equal(typedSecret(' abc '), 'abc');
});

const APP: AppConfig = {
  appName: 'App', timeZone: '', dateFormat: 'med', hour12: true, showResourceGroups: true,
  policyNameTemplate: '{resource} Policy', policyNameTemplateShared: '{service}', proxyDefaultDomain: '',
};

test('General trims text fields and is dirty only on a real change', () => {
  assert.equal(generalDirty({ ...APP, appName: ' App ' }, APP), false);
  assert.equal(generalDirty({ ...APP, hour12: false }, APP), true);
  assert.equal(generalDirty(APP, undefined), false);
  assert.equal(generalPayload({ ...APP, appName: ' X ', policyNameTemplate: ' {resource} ' }).appName, 'X');
  assert.equal(generalPayload({ ...APP, policyNameTemplate: ' {resource} ' }).policyNameTemplate, '{resource}');
  const extra = { ...APP, unexpected: 1 } as unknown as AppConfig;
  assert.equal('unexpected' in generalPayload(extra), false);
});

test('a template token replaces the selection and moves the caret after it', () => {
  assert.deepEqual(insertToken('ab', 1, 1, '{x}'), { text: 'a{x}b', caret: 4 });
  assert.deepEqual(insertToken('abcd', 1, 3, '{x}'), { text: 'a{x}d', caret: 4 });
});

test('Telegram sends tenant activity only from the main account and keeps a blank token out', () => {
  const form = { enabled: true, chatId: ' -100 ', categories: {}, netbirdEvents: [], token: ' ', tenantActivity: true };
  const main = telegramPayload(form, false);
  assert.equal(main.tenantActivity, true);
  assert.equal(main.chatId, '-100');
  assert.equal(main.token, undefined);
  assert.equal('tenantActivity' in telegramPayload(form, true), false);
});

test('auto-created topic names keep the category labels and prefix NetBird kinds', () => {
  const names = telegramTopicNames([{ key: 'requests', label: 'Access requests (approve/deny)' }], [{ key: 'nb_peers', label: 'Peers' }]);
  assert.deepEqual(names, { requests: 'Access requests (approve/deny)', nb_peers: 'NetBird · Peers' });
});

test('SMTP falls back to port 587 and keeps a blank password out', () => {
  const p = smtpPayload({ enabled: true, host: ' h ', port: '', secure: false, user: ' u ', from: '', pass: '', complianceBlockedEmail: true, signInEmail: false });
  assert.equal(p.port, 587);
  assert.equal(p.host, 'h');
  assert.equal(p.user, 'u');
  assert.equal(p.pass, undefined);
  assert.equal(smtpPayload({ enabled: true, host: 'h', port: '465', secure: true, user: '', from: '', pass: 'pw', complianceBlockedEmail: false, signInEmail: true }).pass, 'pw');
});

test('turning a parent setting off also clears its dependent setting', () => {
  assert.deepEqual(mfaPatch(false), { mfa_enabled: false, mfa_remember_browser: false });
  assert.deepEqual(mfaPatch(true), { mfa_enabled: true });
  assert.deepEqual(sessionExpiryPatch(false), { peer_login_expiration_enabled: false, peer_inactivity_expiration_enabled: false });
  assert.deepEqual(trafficEventsPatch(false), { network_traffic_logs_enabled: false, network_traffic_packet_counter_enabled: false });
});

test('automatic updates round-trip through one stored string', () => {
  assert.deepEqual(autoUpdateState(''), { method: 'disabled', version: '' });
  assert.deepEqual(autoUpdateState('disabled'), { method: 'disabled', version: '' });
  assert.deepEqual(autoUpdateState('latest'), { method: 'latest', version: '' });
  assert.deepEqual(autoUpdateState('custom'), { method: 'custom', version: '' });
  assert.deepEqual(autoUpdateState('0.52.2'), { method: 'custom', version: '0.52.2' });
  assert.equal(autoUpdateFromVersion(''), 'custom');
  assert.equal(autoUpdateFromVersion('0.6'), '0.6');
});

test('durations show in days when whole days, otherwise hours', () => {
  assert.deepEqual(durationParts(86400 * 7), { value: 7, unit: 86400 });
  assert.deepEqual(durationParts(3600 * 5), { value: 5, unit: 3600 });
  assert.deepEqual(durationParts(0), { value: 0, unit: 3600 });
});

test('tags are trimmed and de-duplicated; JWT claims drop spaces', () => {
  assert.deepEqual(addTag(['a'], ' b '), ['a', 'b']);
  assert.deepEqual(addTag(['a'], 'a'), ['a']);
  assert.deepEqual(addTag(['a'], '  '), ['a']);
  assert.equal(jwtClaim('my groups'), 'mygroups');
});

test('Tenant Defaults keeps an unmanaged hostname-collision setting', () => {
  assert.equal(hostnameCollisionOption(null), 'unmanaged');
  assert.equal(hostnameCollisionOption(undefined), 'unmanaged');
  assert.equal(hostnameCollisionOption(true), 'on');
  assert.equal(hostnameCollisionValue('unmanaged'), null);
  assert.equal(hostnameCollisionValue('off'), false);
});

test('webhook endpoints and the events confirm text follow the account', () => {
  assert.equal(notifEndpoint('https://x/api/webhook/t/abc'), 'https://x/api/integrations/netbird-notifications/t/abc');
  assert.equal(isTenantEndpoint('https://x/api/webhook/t/abc'), true);
  assert.equal(isTenantEndpoint('https://x/api/webhook'), false);
  assert.match(eventsConfirmText(false), /WEBHOOK_AUTH_TOKEN/);
  assert.doesNotMatch(eventsConfirmText(true), /WEBHOOK_AUTH_TOKEN/);
});

test('the silence threshold accepts whole hours from 0 to 168', () => {
  assert.deepEqual(silenceDraft(null, 24), { value: '24', valid: true, parsed: 24, dirty: false });
  assert.equal(silenceDraft('48', 24).dirty, true);
  assert.equal(silenceDraft('24', 24).dirty, false);
  assert.equal(silenceDraft('169', 24).valid, false);
  assert.equal(silenceDraft('1.5', 24).valid, false);
  assert.equal(silenceDraft('0', 24).dirty, true);
});

test('retention warns below 24 months and describes long windows', () => {
  assert.equal(retentionWarn(0), false);
  assert.equal(retentionWarn(365), true);
  assert.equal(retentionWarn(730), false);
  assert.equal(retentionHint(730), '≈ 2.0 year(s). ');
  assert.equal(retentionHint(90), '≈ 3 month(s). ');
  assert.equal(retentionHint(7), '');
});

test('approvals keep only complete approver rows and reject reversed delegations', () => {
  const users = [{ id: 'u1', name: 'Ann', email: 'ann@x' }];
  const ok = approvalsPayload({
    groupIds: ['g'], chatId: ' -1 ',
    approvers: [{ telegramId: ' 5 ', userId: 'u1' }, { telegramId: '', userId: 'u1' }],
    delegates: [{ userId: 'u1', from: '2026-01-01', until: '2026-01-05' }, { userId: '', from: '2026-01-01', until: '2026-01-05' }],
  }, users);
  assert.ok('payload' in ok);
  if ('payload' in ok) {
    assert.deepEqual(ok.payload.telegramApprovers, [{ telegramId: '5', userId: 'u1', name: 'Ann', email: 'ann@x' }]);
    assert.equal(ok.payload.telegramChatId, '-1');
    assert.deepEqual(ok.payload.delegates, [{ user: { id: 'u1', email: 'ann@x', name: 'Ann' }, from: '2026-01-01', until: '2026-01-05' }]);
  }
  const bad = approvalsPayload({ groupIds: [], chatId: '', approvers: [], delegates: [{ userId: 'u1', from: '2026-02-01', until: '2026-01-01' }] }, users);
  assert.deepEqual(bad, { error: 'A delegation ends before it starts - fix the dates.' });
});

test('a stored delegate missing from the user list is saved unchanged', () => {
  const stored = { id: '', email: 'gone@x', name: 'Gone' };
  const r = approvalsPayload({ groupIds: [], chatId: '', approvers: [], delegates: [{ userId: '', from: '2026-01-01', until: '2026-01-02', user: stored }] }, []);
  assert.ok('payload' in r && r.payload.delegates[0].user === stored);
  assert.equal(delegationActive({ from: '2026-01-01', until: '2026-01-02' }, '2026-01-02'), true);
  assert.equal(delegationActive({ from: '2026-01-01', until: '2026-01-02' }, '2026-01-03'), false);
});

test('permissions keep users that are no longer listed', () => {
  const loaded = new Map<string, FeaturePermUser>([['gone', { id: 'gone', email: 'g@x', name: 'Gone' }]]);
  const cfg = permissionsPayload(['peers.all', 'audit.view'], { 'peers.all': { userIds: ['u1', 'gone', 'lost'], groupIds: ['g1'] } },
    [{ id: 'u1', email: 'a@x', name: '' }], loaded);
  assert.deepEqual(cfg['peers.all'].users, [
    { id: 'u1', email: 'a@x', name: 'a@x' },
    { id: 'gone', email: 'g@x', name: 'Gone' },
    { id: 'lost', email: '', name: 'lost' },
  ]);
  assert.deepEqual(cfg['audit.view'], { users: [], groupIds: [] });
});

test('selectors show only known ids and keep unknown ids in place on change', () => {
  const known = new Set(['a', 'b', 'c']);
  assert.deepEqual(resolvedIds(['x', 'a', 'y'], known), ['a']);
  assert.deepEqual(mergeSelection(['x', 'a', 'y', 'b'], ['b'], known), ['x', 'y', 'b']);
  assert.deepEqual(mergeSelection(['x', 'a'], ['a', 'c'], known), ['x', 'a', 'c']);
  assert.deepEqual(mergeSelection(['x'], [], known), ['x']);
});

test('security helpers match the old inline rules', () => {
  assert.deepEqual(emailList(' a@x, ,b@x '), ['a@x', 'b@x']);
  assert.equal(workEndOption(24), '0');
  assert.equal(workEndValue('0'), 24);
  assert.equal(workEndValue('17'), 17);
  assert.deepEqual(toggleDay([1, 2], 2), [1]);
  assert.deepEqual(toggleDay([1], 3), [1, 3]);
  assert.equal(nonNegative('-4'), 0);
  assert.equal(nonNegative('abc'), 0);
  assert.equal(edrDays('0'), 1);
  assert.equal(edrDays('900'), 365);
  const free = freeOs([{ os: 'ios', durationDays: null }], [{ value: 'ios' as const }, { value: 'linux' as const }]);
  assert.deepEqual(free, [{ value: 'linux' }]);
});
