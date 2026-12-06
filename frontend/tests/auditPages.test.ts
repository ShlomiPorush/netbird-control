import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTION_LABELS, actionLabel, formatActionKey } from '../src/lib/auditLabels.ts';
import {
  APP_CHANGES_SORTS,
  columnSortParams,
  featureLabel,
  IP_HISTORY_SORT_KEYS,
  legacyAdminPath,
  NETBIRD_EVENT_SORTS,
  NEWEST_FIRST,
  sortChoiceParams,
} from '../src/lib/auditPages.ts';

test('labels keep the app entries and add the Telegram-only keys', () => {
  assert.equal(ACTION_LABELS['resource.create'], 'Created resource');
  assert.equal(ACTION_LABELS['request.deny'], 'Denied an access request');
  assert.equal(ACTION_LABELS['peer.bulk_delete'], 'Deleted multiple peers');
  assert.equal(ACTION_LABELS['automation.run'], 'Ran an automation');
  assert.equal(ACTION_LABELS['user.invite.resend'], 'Re-sent a user invitation');
  assert.equal(ACTION_LABELS['webhook.nbstream'], 'Auto-configured NetBird event streaming');
});

test('a labelled key uses its label', () => {
  assert.equal(actionLabel('group.bulk_delete'), 'Deleted multiple groups');
  assert.equal(actionLabel('tenant.plan'), 'Changed tenant subscription plan');
});

test('an unknown key is formatted word by word', () => {
  assert.equal(formatActionKey('peer.bulk_delete'), 'Peer Bulk Delete');
  assert.equal(actionLabel('backup.passphrase'), 'Backup Passphrase');
  assert.equal(actionLabel('settings.netbird_account'), 'Settings Netbird Account');
  assert.equal(actionLabel('remote_access.setup_key'), 'Remote Access Setup Key');
  assert.equal(actionLabel('toString'), 'ToString');
  assert.equal(actionLabel(''), '');
});

test('legacy /admin tabs go to the Audit Logs pages', () => {
  assert.equal(legacyAdminPath(null, false), '/events/app-changes');
  assert.equal(legacyAdminPath('app', false), '/events/app-changes');
  assert.equal(legacyAdminPath('nope', false), '/events/app-changes');
  assert.equal(legacyAdminPath('netbird', false), '/events/audit');
  assert.equal(legacyAdminPath('ips', false), '/events/ip-history');
  assert.equal(legacyAdminPath('outbound', false), '/events/notifications');
});

test('in tenant mode Notifications falls back to App Changes', () => {
  assert.equal(legacyAdminPath('outbound', true), '/events/app-changes');
  assert.equal(legacyAdminPath('netbird', true), '/events/audit');
  assert.equal(legacyAdminPath('ips', true), '/events/ip-history');
});

test('sort menus send the server sort keys', () => {
  assert.deepEqual(sortChoiceParams(NEWEST_FIRST), {});
  assert.deepEqual(sortChoiceParams('time:asc'), { sort: 'time', dir: 'asc' });
  assert.deepEqual(sortChoiceParams('bogus'), {});
  assert.deepEqual(APP_CHANGES_SORTS.map((c) => c.label), [
    'Newest First', 'Oldest First', 'User A-Z', 'User Z-A', 'Action A-Z', 'Action Z-A', 'Target A-Z', 'Target Z-A',
  ]);
  assert.deepEqual(APP_CHANGES_SORTS.map((c) => sortChoiceParams(c.value).sort ?? null), [
    null, 'time', 'user', 'user', 'action', 'action', 'target', 'target',
  ]);
  assert.deepEqual(NETBIRD_EVENT_SORTS.map((c) => c.label), ['Newest First', 'Oldest First', 'Initiator ID A-Z', 'Initiator ID Z-A']);
  assert.deepEqual(NETBIRD_EVENT_SORTS.map((c) => c.value), ['', 'event:asc', 'user:asc', 'user:desc']);
});

test('table sorting maps to allowed server keys only', () => {
  assert.deepEqual(columnSortParams([{ id: 'lastSeen', desc: true }], IP_HISTORY_SORT_KEYS), { sort: 'lastSeen', dir: 'desc' });
  assert.deepEqual(columnSortParams([{ id: 'ip', desc: false }], IP_HISTORY_SORT_KEYS), { sort: 'ip', dir: 'asc' });
  assert.deepEqual(columnSortParams([{ id: 'other', desc: false }], IP_HISTORY_SORT_KEYS), {});
  assert.deepEqual(columnSortParams([], IP_HISTORY_SORT_KEYS), {});
});

test('feature slugs read as labels', () => {
  assert.equal(featureLabel('access-granted'), 'Access Granted');
  assert.equal(featureLabel('nb_peers'), 'NetBird Peers');
  assert.equal(featureLabel(''), '');
});
