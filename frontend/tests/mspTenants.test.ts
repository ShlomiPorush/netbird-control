import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FleetReportTenant, MspBillingPlan, MspDigestConfig, MspTenant, TenantDriftItem } from '../src/lib/types.ts';
import {
  addDigestEmail,
  canSendDigest,
  hasUnsavedDigestChanges,
  digestSendText,
  estimatedMonthlyCost,
  fleetClientsText,
  fleetServiceUserState,
  formatCost,
  formatPlanPrice,
  groupsNotAdded,
  incompleteSetupSteps,
  INVALID_EMAIL_TEXT,
  isDigestDirty,
  isDomainVerified,
  isDriftInSync,
  isManageableTenant,
  isPlausibleEmail,
  isReferenceOnlyDriftRow,
  isTrialExpired,
  isValidTenantDomain,
  PLAN_PICKER_WORDS,
  planButtonLabel,
  planCellState,
  planChangeConfirm,
  readinessPassed,
  setupIncompleteMessage,
  switchIdFor,
  tenantCredentialState,
  tenantMatches,
  tenantStatus,
} from '../src/lib/mspTenants.ts';

const NOW = Date.parse('2026-12-03T12:00:00.000Z');
const DAY = 86_400_000;

function tenant(overrides: Partial<MspTenant> = {}): MspTenant {
  return {
    id: 't-1',
    name: 'Acme',
    domain: 'acme.example',
    status: 'active',
    activatedAt: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    groups: [],
    usage: { activeUsers: 3, totalUsers: 4, activePeers: 20, totalPeers: 25 },
    plan: { tier: 'team', remainingTrialDays: null },
    hasApiToken: true,
    serviceUser: null,
    ...overrides,
  };
}

const TEAM: MspBillingPlan = { name: 'Team', tier: 'team', priceMonthly: 5, priceId: 'price-team', description: '', features: [] };
const BUSINESS: MspBillingPlan = { name: 'Business', tier: 'business', priceMonthly: 12, priceId: 'price-business', description: '', features: [] };
const CATALOG = [TEAM, BUSINESS];

test('every known status keeps its label and tone, anything else shows as itself', () => {
  assert.deepEqual(tenantStatus('active'), { key: 'active', label: 'Active', variant: 'green' });
  assert.deepEqual(tenantStatus('PENDING'), { key: 'pending', label: 'Pending Verification', variant: 'netbird' });
  assert.deepEqual(tenantStatus('invited'), { key: 'invited', label: 'Invited', variant: 'blueDark' });
  assert.deepEqual(tenantStatus('existing'), { key: 'existing', label: 'Existing Account', variant: 'gray' });
  assert.deepEqual(tenantStatus('disabled'), { key: 'other', label: 'disabled', variant: 'gray' });
  assert.deepEqual(tenantStatus(''), { key: 'other', label: '-', variant: 'gray' });
  assert.equal(tenantStatus('toString').key, 'other');
});

test('only invited tenants cannot be managed, and a pending one can', () => {
  assert.equal(isManageableTenant('active'), true);
  assert.equal(isManageableTenant('pending'), true);
  assert.equal(isManageableTenant('existing'), true);
  assert.equal(isManageableTenant('invited'), false);
});

test('a domain counts as verified when the tenant is active or was activated', () => {
  assert.equal(isDomainVerified({ status: 'active', activatedAt: '' }), true);
  assert.equal(isDomainVerified({ status: 'pending', activatedAt: '2026-01-01T00:00:00.000Z' }), true);
  assert.equal(isDomainVerified({ status: 'pending', activatedAt: '' }), false);
});

test('a trial is expired only on a free or trial tier with no days left', () => {
  assert.equal(isTrialExpired({ tier: 'trial', remainingTrialDays: 0 }), true);
  assert.equal(isTrialExpired({ tier: 'free', remainingTrialDays: 0 }), true);
  assert.equal(isTrialExpired({ tier: '', remainingTrialDays: 0 }), true);
  assert.equal(isTrialExpired({ tier: 'trial', remainingTrialDays: 3 }), false);
  assert.equal(isTrialExpired({ tier: 'trial', remainingTrialDays: null }), false);
  assert.equal(isTrialExpired({ tier: 'team', remainingTrialDays: 0 }), false);
  assert.equal(isTrialExpired(null), false);
});

test('the plan cell shows "-" for any tenant that is not active or has no plan', () => {
  for (const status of ['pending', 'invited', 'existing']) {
    assert.deepEqual(planCellState(status, { tier: 'trial', remainingTrialDays: 0 }), { kind: 'none' });
  }
  assert.deepEqual(planCellState('active', null), { kind: 'none' });
  assert.deepEqual(planCellState('active', undefined), { kind: 'none' });
});

test('the plan cell shows Trial Expired for an active tenant whose trial ran out', () => {
  assert.deepEqual(planCellState('active', { tier: 'trial', remainingTrialDays: 0 }), { kind: 'expired' });
});

test('the plan cell names the tier with its dot and the trial days left', () => {
  assert.deepEqual(planCellState('active', { tier: 'business', remainingTrialDays: null }), { kind: 'tier', tier: 'business', label: 'Business', dot: 'netbird', suffix: '' });
  assert.deepEqual(planCellState('active', { tier: 'Team', remainingTrialDays: null }), { kind: 'tier', tier: 'team', label: 'Team', dot: 'sky', suffix: '' });
  assert.deepEqual(planCellState('active', { tier: 'free', remainingTrialDays: 4 }), { kind: 'tier', tier: 'free', label: 'Free', dot: 'gray', suffix: '' });
  assert.deepEqual(planCellState('active', { tier: 'trial', remainingTrialDays: 1 }), { kind: 'tier', tier: 'trial', label: 'Free Trial', dot: 'purple', suffix: ' (1 day left)' });
  assert.deepEqual(planCellState('active', { tier: 'trial', remainingTrialDays: 9 }), { kind: 'tier', tier: 'trial', label: 'Free Trial', dot: 'purple', suffix: ' (9 days left)' });
});

test('enterprise and unknown tiers keep their name with the grey dot', () => {
  assert.deepEqual(planCellState('active', { tier: 'enterprise', remainingTrialDays: null }), { kind: 'tier', tier: 'enterprise', label: 'Enterprise', dot: 'gray', suffix: '' });
  assert.deepEqual(planCellState('active', { tier: 'pro', remainingTrialDays: null }), { kind: 'tier', tier: 'pro', label: 'pro', dot: 'gray', suffix: '' });
});

test('the estimate is empty for a tenant that is not active or has no usage', () => {
  assert.equal(estimatedMonthlyCost(tenant({ status: 'pending' }), CATALOG), null);
  assert.equal(estimatedMonthlyCost(tenant({ status: 'invited' }), CATALOG), null);
  assert.equal(estimatedMonthlyCost(tenant({ usage: null }), CATALOG), null);
});

test('free and trial tenants cost nothing, even without a catalog', () => {
  assert.equal(estimatedMonthlyCost(tenant({ plan: { tier: 'free', remainingTrialDays: null } }), undefined), 0);
  assert.equal(estimatedMonthlyCost(tenant({ plan: { tier: 'trial', remainingTrialDays: 0 } }), undefined), 0);
});

test('a tier the catalog has no price for gives no estimate', () => {
  assert.equal(estimatedMonthlyCost(tenant({ plan: { tier: 'enterprise', remainingTrialDays: null } }), CATALOG), null);
  assert.equal(estimatedMonthlyCost(tenant(), undefined), null);
  assert.equal(estimatedMonthlyCost(tenant({ plan: null }), CATALOG), null);
  assert.equal(estimatedMonthlyCost(tenant(), [{ ...TEAM, priceMonthly: null }]), null);
});

test('the estimate charges every active user and half a unit per peer above the included ones', () => {
  assert.equal(estimatedMonthlyCost(tenant(), CATALOG), 15);
  const busy = tenant({ plan: { tier: 'business', remainingTrialDays: null }, usage: { activeUsers: 2, totalUsers: 2, activePeers: 130, totalPeers: 130 } });
  assert.equal(estimatedMonthlyCost(busy, CATALOG), 2 * 12 + (130 - 120) * 0.5);
  const atLimit = tenant({ usage: { activeUsers: 0, totalUsers: 0, activePeers: 100, totalPeers: 100 } });
  assert.equal(estimatedMonthlyCost(atLimit, CATALOG), 0);
});

test('costs show two decimals with the dollar sign first and the euro sign last', () => {
  assert.equal(formatCost(12, 'usd'), '$ 12.00');
  assert.equal(formatCost(12.5, 'USD'), '$ 12.50');
  assert.equal(formatCost(12, 'eur'), '12.00 €');
  assert.equal(formatCost(12, 'gbp'), '£12.00');
  assert.equal(formatCost(12, 'chf').replace(/ /g, ' '), 'CHF 12.00');
});

test('plan prices show whole units like the dashboard card, and other currencies by their code', () => {
  assert.equal(formatPlanPrice(5, 'usd'), '$5');
  assert.equal(formatPlanPrice(12, 'eur'), '12€');
  assert.equal(formatPlanPrice(12, 'gbp'), '£12');
  assert.equal(formatPlanPrice(12.5, 'chf').replace(/ /g, ' '), 'CHF 12.5');
});

test('the plan button says Current Plan, Upgrade or Downgrade by price', () => {
  assert.equal(planButtonLabel(TEAM, TEAM), 'Current Plan');
  assert.equal(planButtonLabel(BUSINESS, TEAM), 'Upgrade To Business');
  assert.equal(planButtonLabel(TEAM, BUSINESS), 'Downgrade To Team');
  assert.equal(planButtonLabel(TEAM, undefined), 'Upgrade To Team');
  assert.equal(planButtonLabel(TEAM, { ...BUSINESS, priceMonthly: null }), 'Upgrade To Team');
  assert.equal(planButtonLabel(BUSINESS, undefined, PLAN_PICKER_WORDS), 'Continue With Business');
  assert.equal(planButtonLabel(TEAM, BUSINESS, PLAN_PICKER_WORDS), 'Downgrade To Team');
});

test('the billing confirmation names the tenant, the plan and the price', () => {
  assert.deepEqual(planChangeConfirm('Acme', BUSINESS, 'eur'), {
    title: 'Change Plan To Business',
    message: 'This subscribes Acme to the Business plan at 12€ per user / month, billed to your MSP account. This is a real billing change.',
  });
  assert.match(planChangeConfirm('Acme', { ...TEAM, priceMonthly: null }, 'usd').message, /at the listed price per user/);
});

test('readiness counts the passed checks, and a tenant without readiness sorts last', () => {
  assert.equal(readinessPassed({ verified: true, serviceUser: true, webhookEvents: false, webhookNotif: true, telegram: false }), 3);
  assert.equal(readinessPassed(undefined), -1);
});

test('the key tone warns 30 days before the managed token expires and shows a stored token', () => {
  assert.equal(tenantCredentialState({ hasApiToken: true, serviceUser: { name: 's', rotatedAt: '', expiresAt: new Date(NOW + 10 * DAY).toISOString() } }, NOW), 'expiring');
  assert.equal(tenantCredentialState({ hasApiToken: true, serviceUser: { name: 's', rotatedAt: '', expiresAt: new Date(NOW + 200 * DAY).toISOString() } }, NOW), 'ok');
  assert.equal(tenantCredentialState({ hasApiToken: true, serviceUser: null }, NOW), 'ok');
  assert.equal(tenantCredentialState({ hasApiToken: false, serviceUser: null }, NOW), 'none');
  assert.equal(fleetServiceUserState({ ok: false, expiresAt: null }, NOW), 'none');
  assert.equal(fleetServiceUserState({ ok: true, expiresAt: new Date(NOW + 5 * DAY).toISOString() }, NOW), 'expiring');
  assert.equal(fleetServiceUserState({ ok: true, expiresAt: null }, NOW), 'ok');
});

test('search matches the name or the domain, ignoring case', () => {
  assert.equal(tenantMatches({ name: 'Acme Inc', domain: 'acme.example' }, 'ACME'), true);
  assert.equal(tenantMatches({ name: 'Acme Inc', domain: 'acme.example' }, 'example'), true);
  assert.equal(tenantMatches({ name: 'Acme Inc', domain: 'acme.example' }, 'globex'), false);
  assert.equal(tenantMatches({ name: 'Acme Inc', domain: 'acme.example' }, '  '), true);
});

test('Manage switches with the switcher item that belongs to the tenant', () => {
  const switcher = [
    { id: 'sw-1', accountId: 't-1', name: 'Acme', domain: 'acme.example', status: 'active' },
    { id: 'sw-2', accountId: 'acc-2', name: 'Globex', domain: 'globex.example', status: 'active' },
  ];
  assert.equal(switchIdFor({ id: 't-1', domain: 'x.example' }, switcher), 'sw-1');
  assert.equal(switchIdFor({ id: 't-9', domain: 'globex.example' }, switcher), 'sw-2');
  assert.equal(switchIdFor({ id: 't-7', domain: 'other.example' }, switcher), 't-7');
  assert.equal(switchIdFor({ id: 't-8', domain: '' }, [{ ...switcher[0], id: 'sw-3', accountId: '', domain: '' }]), 't-8');
});

test('the Add Group picker lists only the groups the tenant does not have yet', () => {
  const all = [{ id: 'g-1', name: 'All' }, { id: 'g-2', name: 'Admins' }, { id: 'g-3', name: 'Support' }];
  assert.deepEqual(groupsNotAdded(all, [{ id: 'g-2' }])?.map((g) => g.id), ['g-1', 'g-3']);
  assert.deepEqual(groupsNotAdded(all, [])?.map((g) => g.id), ['g-1', 'g-2', 'g-3']);
  assert.deepEqual(groupsNotAdded(all, all), []);
  assert.equal(groupsNotAdded(undefined, [{ id: 'g-2' }]), undefined);
});

test('the tenant domain is checked like the server checks it', () => {
  assert.equal(isValidTenantDomain(' Acme.DE '), true);
  assert.equal(isValidTenantDomain('sub.acme-corp.co.uk'), true);
  assert.equal(isValidTenantDomain('acme'), false);
  assert.equal(isValidTenantDomain('-acme.de'), false);
  assert.equal(isValidTenantDomain('acme..de'), false);
});

test('only setup steps that were tried and failed are reported', () => {
  assert.deepEqual(incompleteSetupSteps(undefined), []);
  assert.deepEqual(incompleteSetupSteps({ provisioned: null, seeded: true, notifications: null, events: null }), []);
  assert.deepEqual(incompleteSetupSteps({ provisioned: false, seeded: false, notifications: false, events: false }), [
    'Create Managed Service User',
    'Sync Settings From Defaults',
    'Configure Account Notifications In NetBird',
    'Configure Activity Events In NetBird',
  ]);
  const text = setupIncompleteMessage(['Sync Settings From Defaults']);
  assert.match(text, /Settings Sync and Tenant API Access in the tenant's menu/);
  assert.doesNotMatch(text, /key icon/);
});

const row = (key: string, main: string, match: boolean): TenantDriftItem => ({ key, label: key, main, tenant: match ? main : 'other', match });

test('the webhook token rows are for reference only, a NetBird row never is', () => {
  assert.equal(isReferenceOnlyDriftRow(row('webhookEvents', '-', false)), true);
  assert.equal(isReferenceOnlyDriftRow(row('webhookNotif', '-', true)), true);
  assert.equal(isReferenceOnlyDriftRow(row('someToken', 'On', true)), true);
  assert.equal(isReferenceOnlyDriftRow(row('nb.dnsDomain', '-', false)), false);
  assert.equal(isReferenceOnlyDriftRow(row('retentionDays', '30', true)), false);
});

test('Settings Sync is in sync when every compared row matches, whatever the token rows say', () => {
  const items = [row('retentionDays', '30', true), row('nb.peerApproval', 'On', true), row('webhookEvents', '-', false), row('webhookNotif', '-', false)];
  assert.equal(isDriftInSync(items), true);
  assert.equal(isDriftInSync([...items, row('blocklist', '3 entries', false)]), false);
  assert.equal(isDriftInSync([row('nb.dnsDomain', '-', false), row('retentionDays', '30', true)]), false);
  assert.equal(isDriftInSync([row('webhookEvents', '-', true)]), false);
  assert.equal(isDriftInSync([]), false);
});

test('digest emails follow the server rule for a plausible address', () => {
  for (const ok of ['ops@example.com', 'a@b.co', 'first.last+tag@sub.example.org']) assert.equal(isPlausibleEmail(ok), true, ok);
  for (const bad of ['', 'ops', 'ops@', '@example.com', 'ops@example', 'ops@example.', 'ops@.com', 'a b@example.com', 'a@b@c.com', 42, `${'a'.repeat(250)}@b.co`]) {
    assert.equal(isPlausibleEmail(bad), false, String(bad));
  }
});

test('an email becomes a chip only when it is valid, and only once', () => {
  assert.deepEqual(addDigestEmail([], ' ops@example.com '), { emails: ['ops@example.com'], error: '' });
  assert.deepEqual(addDigestEmail(['ops@example.com'], 'ops@example.com'), { emails: ['ops@example.com'], error: '' });
  assert.deepEqual(addDigestEmail(['ops@example.com'], 'not-an-email'), { emails: ['ops@example.com'], error: INVALID_EMAIL_TEXT });
  assert.deepEqual(addDigestEmail([], '   '), { emails: [], error: '' });
});

const SAVED: MspDigestConfig = { enabled: true, day: 1, hour: 8, telegram: true, emails: ['ops@example.com'] };

test('the digest form is dirty as soon as any field differs from the saved config', () => {
  assert.equal(isDigestDirty({ ...SAVED, emails: [...SAVED.emails] }, SAVED), false);
  assert.equal(isDigestDirty({ ...SAVED, enabled: false }, SAVED), true);
  assert.equal(isDigestDirty({ ...SAVED, day: 2 }, SAVED), true);
  assert.equal(isDigestDirty({ ...SAVED, hour: 9 }, SAVED), true);
  assert.equal(isDigestDirty({ ...SAVED, telegram: false }, SAVED), true);
  assert.equal(isDigestDirty({ ...SAVED, emails: [] }, SAVED), true);
  assert.equal(isDigestDirty({ ...SAVED, emails: ['other@example.com'] }, SAVED), true);
});

const IDLE = { edited: null, latest: SAVED, emailDraft: '', saving: false, fetching: false };

test('Send Now compares the edits with the latest saved config, not with an older copy', () => {
  assert.equal(canSendDigest(IDLE), true);
  assert.equal(canSendDigest({ ...IDLE, edited: { ...SAVED, emails: [...SAVED.emails] } }), true);
  assert.equal(canSendDigest({ ...IDLE, edited: { ...SAVED, hour: 10 } }), false);
  const newer = { ...SAVED, emails: ['new-owner@example.com'] };
  assert.equal(canSendDigest({ ...IDLE, edited: SAVED, latest: newer }), false);
  assert.equal(hasUnsavedDigestChanges({ ...IDLE, edited: SAVED, latest: newer }), true);
});

test('Send Now waits for a typed address, a save and a reload of the digest settings', () => {
  assert.equal(canSendDigest({ ...IDLE, emailDraft: 'new@example.com' }), false);
  assert.equal(hasUnsavedDigestChanges({ ...IDLE, emailDraft: 'new@example.com' }), true);
  assert.equal(canSendDigest({ ...IDLE, emailDraft: '  ' }), true);
  assert.equal(canSendDigest({ ...IDLE, saving: true }), false);
  assert.equal(canSendDigest({ ...IDLE, fetching: true }), false);
  assert.equal(hasUnsavedDigestChanges({ ...IDLE, fetching: true }), false);
  assert.equal(canSendDigest({ ...IDLE, latest: undefined }), false);
});

test('the send result says when nothing went out', () => {
  assert.equal(digestSendText({ telegram: false, emails: 0 }), 'Nothing was sent. Turn on Telegram or add an email.');
  assert.equal(digestSendText({ telegram: true, emails: 0 }), 'Sent: Telegram yes, 0 emails');
  assert.equal(digestSendText({ telegram: false, emails: 1 }), 'Sent: Telegram no, 1 email');
  assert.equal(digestSendText({ telegram: true, emails: 3 }), 'Sent: Telegram yes, 3 emails');
});

test('the Clients cell says No peers instead of up to date for an empty tenant', () => {
  const base: Pick<FleetReportTenant, 'peers' | 'versions'> = { peers: { total: 0, online: 0, offline30d: 0 }, versions: { latest: '0.60.0', outdated: 0 } };
  assert.equal(fleetClientsText(base), 'No peers');
  assert.equal(fleetClientsText({ ...base, peers: { total: 4, online: 2, offline30d: 0 } }), 'up to date');
  assert.equal(fleetClientsText({ peers: { total: 4, online: 2, offline30d: 0 }, versions: { latest: '0.60.0', outdated: 2 } }), '2 outdated');
});
