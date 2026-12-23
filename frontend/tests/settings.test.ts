import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptedSection, activeSection, addTag, approvalsPayload, autoUpdateFromVersion, autoUpdateState, defaultSection, delegationActive,
  durationParts, edrDays, eventsConfirmText, freeOs, generalDirty, generalPayload, hostnameCollisionOption,
  hostnameCollisionValue, insertToken, isTenantEndpoint, jwtClaim, mergeSelection, mfaPatch, movedSettingsTab, nonNegative,
  notifEndpoint, permissionsPayload, resolvedIds, retentionHint, retentionWarn, sessionExpiryPatch, silenceDraft, smtpPayload,
  telegramPayload, telegramTopicNames, toggleDay, trafficEventsPatch, typedSecret, visibleSections, workEndOption, workEndValue,
  browserFilesPatch, browserSaveError, CREATE_DEFAULTS, crChanged, crInUse, crStatus, deviceCount, digits, expiryToSend, exportResultText,
  fmtBytes, gatewayState, hostKeysPayload, importConfirmText, importResultText, inRange, keyStatus, passphraseError, passphraseResultText,
  remoteSaveError, remoteSavedText, remoteSavePayload, replaceDraft, restoreResultText, validStartPage,
  connectionDraft, connectionPayload, connectionValid, screenText,
} from '../src/lib/settingsView.ts';
import type { AppConfig, FeaturePermUser } from '../src/lib/types.ts';
import type { ApiKey, BrowserStatus, RemoteAccessConfig } from '../src/lib/remoteAccess.ts';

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
  assert.equal(visibleSections(false, true).length, 15);
});

test('Email Notifications follows Email (SMTP) on the main account and stays hidden in a tenant', () => {
  const main = visibleSections(false, false);
  assert.equal(main.indexOf('email-notifications'), main.indexOf('smtp') + 1);
  assert.equal(acceptedSection('email-notifications', false), 'email-notifications');
  assert.equal(acceptedSection('email-notifications', true), null);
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
  const p = smtpPayload({ enabled: true, host: ' h ', port: '', secure: false, user: ' u ', from: '', pass: '' });
  assert.equal(p.port, 587);
  assert.equal(p.host, 'h');
  assert.equal(p.user, 'u');
  assert.equal(p.pass, undefined);
  const withPass = smtpPayload({ enabled: true, host: 'h', port: '465', secure: true, user: '', from: '', pass: 'pw' });
  assert.equal(withPass.pass, 'pw');
  assert.deepEqual(Object.keys(withPass).sort(), ['enabled', 'from', 'host', 'pass', 'port', 'secure', 'user']);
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

const remoteForm = (createResources = CREATE_DEFAULTS) => ({
  enabled: true, allowAll: false, guacdHost: 'guacd', guacdPort: 4822, namesGuacdHost: 'guacd-names', namesGuacdPort: 4823,
  networks: ['n1'], maxSessionsPerUser: 2, maxSessionsTotal: 20, idleTimeoutMin: 30, maxDurationHours: 8, holdHours: 10,
  clipboard: true, rdp: { colorDepth: 32 }, ssh: { fontSize: 14, colorScheme: 'gray-black' }, createResources,
}) as unknown as RemoteAccessConfig;

test('Remote Access sends launch link settings only when they changed', () => {
  const saved = { ...CREATE_DEFAULTS, networkId: 'n1', profileId: 3, max: 50 };
  assert.equal(crChanged({ ...saved, networkId: 'other', groupId: 'g' }, saved), false);
  assert.equal(crChanged({ ...saved, max: 40 }, saved), true);
  assert.equal(crChanged(CREATE_DEFAULTS, null), false);
  assert.equal('createResources' in remoteSavePayload(remoteForm(saved), [], saved), false);
  const body = remoteSavePayload(remoteForm({ ...saved, enabled: true }), [], saved);
  assert.deepEqual(body.createResources, { enabled: true, profileId: 3, max: 50 });
  assert.equal(body.guacdPort, 4822);
  assert.deepEqual(body.networks, ['n1']);
});

test('connection settings: a saved server opens as it was saved, and only valid ones are sent', () => {
  assert.deepEqual(connectionPayload(connectionDraft()), { previous: '', server: '', screen: null, userName: 'ask', customUserName: '', domain: '', bookmark: null });
  assert.equal(connectionValid(connectionDraft()), false);
  const saved = { screen: { width: 1920, height: 1080 }, userName: 'signedIn' as const, customUserName: '', domain: 'CORP', bookmark: { name: 'CRM', protocol: 'ssh' as const, port: 2222 } };
  const draft = connectionDraft('10.0.0.5', saved);
  assert.equal(draft.size, '1920x1080');
  assert.deepEqual(connectionPayload(draft), { previous: '10.0.0.5', server: '10.0.0.5', ...saved });
  const odd = connectionDraft('10.0.0.5', { ...saved, screen: { width: 1500, height: 900 } });
  assert.equal(odd.size, 'custom');
  assert.deepEqual(connectionPayload(odd).screen, { width: 1500, height: 900 });
  for (const bad of [{ width: '1502' }, { height: '901' }, { width: '600' }, { height: '5000' }, { width: '' }, { userName: 'custom' as const }, { server: ' ' }, { bookmarkName: ' ' }, { port: '0' }, { port: '65536' }]) {
    assert.equal(connectionValid({ ...odd, ...bad }), false, JSON.stringify(bad));
  }
  assert.equal(connectionPayload({ ...odd, customUserName: 'left over' }).customUserName, '');
  assert.equal(connectionPayload({ ...odd, bookmark: false }).bookmark, null);
  assert.equal(screenText(null), 'Automatic');
});

test('SSH host keys drop blank rows and trim the rest', () => {
  assert.deepEqual(hostKeysPayload([{ address: ' 10.0.0.5 ', key: ' k1 ' }, { address: '', key: 'k2' }, { address: 'h', key: ' ' }]), { '10.0.0.5': 'k1' });
});

test('a 502 means saved with NetBird behind; any other status is a refusal', () => {
  assert.deepEqual(remoteSaveError(400, 'Bad value.'), { text: 'Bad value.', refused: true });
  assert.deepEqual(remoteSaveError(502, 'Sync failed.'), { text: 'Sync failed. The settings were saved; NetBird was not fully updated.', refused: false });
  assert.deepEqual(remoteSaveError(null, ''), { text: 'Saving failed.', refused: false });
  assert.deepEqual(browserSaveError(502, 'Sync failed.'), { text: 'Sync failed. The setting was saved; NetBird was not fully updated.', refused: false });
  assert.deepEqual(browserSaveError(null, ''), { text: "The setting couldn't be saved. Try again.", refused: false });
  assert.equal(remoteSavedText(2), 'Saved. NetBird updated: 2 server(s) taken off the gateways.');
  assert.equal(remoteSavedText(0), 'Saved.');
});

test('launch link status and servers in use', () => {
  assert.equal(crStatus(null), 'Not Set Up');
  assert.equal(crStatus({ ...CREATE_DEFAULTS, networkId: 'n1' }), 'Not Set Up');
  assert.equal(crStatus({ ...CREATE_DEFAULTS, networkId: 'n1', profileId: 2 }), 'Off');
  assert.equal(crStatus({ ...CREATE_DEFAULTS, networkId: 'n1', profileId: 2, enabled: true }), 'On');
  assert.equal(crInUse([{ state: 'created' }, { state: 'kept' }, { state: 'removed' }, { state: 'creating' }, { state: 'unknown' }] as never), 4);
  assert.equal(digits('1a2'), 12);
  assert.equal(digits(''), 0);
});

test('Remote Browser fields and gateway state', () => {
  assert.deepEqual(browserFilesPatch(false, true), { files: false, transfer: false });
  assert.deepEqual(browserFilesPatch(true, true), { files: true, transfer: true });
  assert.equal(inRange('5', { min: 1, max: 50 }), true);
  assert.equal(inRange('0', { min: 1, max: 50 }), false);
  assert.equal(inRange('', { min: 1, max: 50 }), false);
  assert.equal(validStartPage(''), true);
  assert.equal(validStartPage('https://portal.example.com'), true);
  assert.equal(validStartPage('ftp://example.com'), false);
  assert.equal(validStartPage('https://user@example.com'), false);
  assert.equal(gatewayState(undefined, true).label, 'Checking...');
  assert.equal(gatewayState(undefined, false).label, 'Status Unavailable');
  const st = { enrolled: true, online: true, ready: false, reason: 'Starting' } as BrowserStatus;
  assert.deepEqual(gatewayState(st, false), { tone: 'warn', label: 'Not Ready', detail: 'Starting' });
  assert.equal(gatewayState({ ...st, ready: true }, false).tone, 'ok');
  assert.equal(deviceCount(1), '1 device');
  assert.equal(deviceCount(3), '3 devices');
});

const apiKey = (patch: Partial<ApiKey>): ApiKey => ({
  id: 1, name: 'Customer File', prefix: 'p', scopes: ['remote-access:launch'], allowedIps: ['203.0.113.10'], createdBy: '', createdAt: '2026-01-01T00:00:00Z',
  expiresAt: null, lastUsedAt: null, lastUsedIp: '', revokedAt: null, revokedBy: '', ...patch,
});

test('replacing a key keeps its exact expiry until the date is touched', () => {
  const now = Date.parse('2026-06-01T12:00:00Z');
  const expiresAt = '2026-09-30T20:59:59.000Z';
  const d = { name: 'n', scopes: [], allowedIps: '', expiresAt: '', ...replaceDraft(apiKey({ expiresAt }), now) };
  assert.equal(d.allowedIps, '203.0.113.10');
  assert.equal(expiryToSend(d), expiresAt);
  const touched = { ...d, expiresAt: '2026-10-15', expiryTouched: true };
  assert.equal(expiryToSend(touched), new Date('2026-10-15T23:59:59').toISOString());
  assert.equal(expiryToSend({ ...d, expiresAt: '', expiryTouched: true }), null);
});

test('replacing an expired key starts with no expiry', () => {
  const now = Date.parse('2026-06-01T12:00:00Z');
  const d = { name: 'n', scopes: [], allowedIps: '', expiresAt: '', ...replaceDraft(apiKey({ expiresAt: '2026-05-01T00:00:00Z' }), now) };
  assert.equal(d.expiresAt, '');
  assert.equal(d.keepExpiry, undefined);
  assert.equal(expiryToSend(d), null);
});

test('key status', () => {
  const now = Date.parse('2026-06-01T12:00:00Z');
  assert.equal(keyStatus(apiKey({ revokedAt: '2026-05-01T00:00:00Z' }), now).label, 'Revoked');
  assert.equal(keyStatus(apiKey({ expiresAt: '2026-05-01T00:00:00Z' }), now).label, 'Expired');
  assert.equal(keyStatus(apiKey({ expiresAt: '2026-07-01T00:00:00Z' }), now).label, 'Active');
});

test('passphrase rules', () => {
  const long = 'x'.repeat(12);
  assert.equal(passphraseError({ next: 'x'.repeat(11), confirm: 'x'.repeat(11), current: '', needCurrent: false }), 'Passphrase must be at least 12 characters.');
  assert.equal(passphraseError({ next: long, confirm: 'y'.repeat(12), current: '', needCurrent: false }), 'Passphrases do not match.');
  assert.equal(passphraseError({ next: long, confirm: long, current: '', needCurrent: true }), 'Enter your current passphrase.');
  assert.equal(passphraseError({ next: long, confirm: long, current: 'z'.repeat(12), needCurrent: true }), '');
  assert.equal(passphraseResultText('set'), 'Encryption passphrase set.');
  assert.equal(passphraseResultText('changed'), 'Passphrase changed.');
});

test('backup texts', () => {
  assert.equal(fmtBytes(500), '500 B');
  assert.equal(fmtBytes(2048), '2.0 KB');
  assert.equal(fmtBytes(3 * 1024 * 1024), '3.0 MB');
  assert.equal(exportResultText({ settings: { a: '1', b: '2' }, tables: { t: [1, 2, 3] } }), 'Exported 2 settings plus 3 configuration rows.');
  assert.ok(importConfirmText(4, true, 'b.json').includes('are REPLACED'));
  assert.ok(!importConfirmText(4, false, 'b.json').includes('REPLACED'));
  assert.ok(importConfirmText(4, false, 'b.json').startsWith('Overwrite the current configuration with 4 settings from "b.json"?'));
  assert.equal(importResultText({ imported: 3, tables: { t: 5 }, skipped: { t: 1 }, skippedSettings: [{ key: 'k', reason: 'unknown' }] }),
    'Restored 3 settings plus 5 configuration rows (1 malformed rows skipped) - applied immediately. Skipped: k (unknown).');
  assert.equal(restoreResultText({ settings: 2, tables: { a: 1, b: 2 } }), 'Restored 2 settings plus 3 configuration rows - applied immediately.');
});
