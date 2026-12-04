import type {
  FleetReportTenant,
  MspBillingPlan,
  MspDigestConfig,
  MspDigestSendResult,
  MspSwitcherItem,
  MspTenant,
  TenantDriftItem,
  TenantReadiness,
} from './types.ts';

export type TenantStatusKey = 'active' | 'pending' | 'invited' | 'existing' | 'other';
export type TenantStatusVariant = 'green' | 'netbird' | 'blueDark' | 'gray';

export interface TenantStatusView {
  key: TenantStatusKey;
  label: string;
  variant: TenantStatusVariant;
}

const KNOWN_STATUSES: Record<Exclude<TenantStatusKey, 'other'>, Omit<TenantStatusView, 'key'>> = {
  active: { label: 'Active', variant: 'green' },
  pending: { label: 'Pending Verification', variant: 'netbird' },
  invited: { label: 'Invited', variant: 'blueDark' },
  existing: { label: 'Existing Account', variant: 'gray' },
};

export function tenantStatus(status: string | undefined | null): TenantStatusView {
  const key = String(status || '').toLowerCase();
  if (Object.prototype.hasOwnProperty.call(KNOWN_STATUSES, key)) {
    const known = key as keyof typeof KNOWN_STATUSES;
    return { key: known, ...KNOWN_STATUSES[known] };
  }
  return { key: 'other', label: status || '-', variant: 'gray' };
}

export const isActiveTenant = (status: string | undefined) => tenantStatus(status).key === 'active';
export const isPendingTenant = (status: string | undefined) => tenantStatus(status).key === 'pending';
export const isManageableTenant = (status: string | undefined) => tenantStatus(status).key !== 'invited';
export const isDomainVerified = (t: Pick<MspTenant, 'activatedAt' | 'status'>) => !!t.activatedAt || isActiveTenant(t.status);

export interface TenantPlan {
  tier: string;
  remainingTrialDays: number | null;
}

export function planTier(plan: TenantPlan | null | undefined): string {
  return String(plan?.tier || '').toLowerCase();
}

export function isTrialExpired(plan: TenantPlan | null | undefined): boolean {
  if (!plan) return false;
  const tier = planTier(plan) || 'free';
  return (tier === 'free' || tier === 'trial') && plan.remainingTrialDays === 0;
}

export type PlanDot = 'netbird' | 'sky' | 'gray' | 'purple';

export type PlanCellState =
  | { kind: 'none' }
  | { kind: 'expired' }
  | { kind: 'tier'; tier: string; label: string; dot: PlanDot; suffix: string };

const PLAN_LABELS: Record<string, string> = {
  business: 'Business',
  team: 'Team',
  free: 'Free',
  trial: 'Free Trial',
  enterprise: 'Enterprise',
};
const PLAN_DOTS: Record<string, PlanDot> = {
  business: 'netbird',
  team: 'sky',
  free: 'gray',
  trial: 'purple',
};

export function planCellState(status: string | undefined, plan: TenantPlan | null | undefined): PlanCellState {
  if (!isActiveTenant(status) || !plan) return { kind: 'none' };
  if (isTrialExpired(plan)) return { kind: 'expired' };
  const tier = planTier(plan) || 'free';
  const days = plan.remainingTrialDays;
  const suffix = tier === 'trial' && days != null ? (days === 1 ? ' (1 day left)' : ` (${days} days left)`) : '';
  return {
    kind: 'tier',
    tier,
    label: Object.prototype.hasOwnProperty.call(PLAN_LABELS, tier) ? PLAN_LABELS[tier] : tier,
    dot: Object.prototype.hasOwnProperty.call(PLAN_DOTS, tier) ? PLAN_DOTS[tier] : 'gray',
    suffix,
  };
}

export const INCLUDED_PEERS = 100;
export const INCLUDED_PEERS_PER_USER = 10;
export const PRICE_PER_EXTRA_PEER = 0.5;

export function catalogPlanFor(tier: string, plans: MspBillingPlan[] | undefined): MspBillingPlan | undefined {
  const wanted = tier.toLowerCase();
  if (!wanted) return undefined;
  return plans?.find((p) => String(p.tier).toLowerCase() === wanted);
}

export function estimatedMonthlyCost(
  tenant: Pick<MspTenant, 'status' | 'usage' | 'plan'>,
  plans: MspBillingPlan[] | undefined,
): number | null {
  if (!isActiveTenant(tenant.status) || !tenant.usage) return null;
  const tier = planTier(tenant.plan);
  if (tier === 'free' || tier === 'trial') return 0;
  const price = catalogPlanFor(tier, plans)?.priceMonthly;
  if (price == null) return null;
  const users = Math.max(tenant.usage.activeUsers || 0, 0);
  const peers = tenant.usage.activePeers || 0;
  const extraPeers = Math.max(peers - (INCLUDED_PEERS + INCLUDED_PEERS_PER_USER * users), 0);
  return users * price + extraPeers * PRICE_PER_EXTRA_PEER;
}

export function formatCost(amount: number, currency: string): string {
  const code = currency.toLowerCase();
  if (code === 'usd') return `$ ${amount.toFixed(2)}`;
  if (code === 'eur') return `${amount.toFixed(2)} €`;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: code.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatPlanPrice(amount: number, currency: string): string {
  const code = currency.toLowerCase();
  if (code === 'usd') return `$${amount}`;
  if (code === 'eur') return `${amount}€`;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: code.toUpperCase(),
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export interface PlanButtonWords {
  upgrade: string;
  downgrade: string;
}
export const PLAN_TAB_WORDS: PlanButtonWords = { upgrade: 'Upgrade To', downgrade: 'Downgrade To' };
export const PLAN_PICKER_WORDS: PlanButtonWords = { upgrade: 'Continue With', downgrade: 'Downgrade To' };

export function planButtonLabel(
  plan: MspBillingPlan,
  current: MspBillingPlan | undefined,
  words: PlanButtonWords = PLAN_TAB_WORDS,
): string {
  if (current && String(current.tier).toLowerCase() === String(plan.tier).toLowerCase()) return 'Current Plan';
  const isDowngrade = !!plan.priceMonthly && !!current?.priceMonthly && plan.priceMonthly < current.priceMonthly;
  return `${isDowngrade ? words.downgrade : words.upgrade} ${plan.name}`;
}

export function planChangeConfirm(tenantName: string, plan: MspBillingPlan, currency: string) {
  const price = plan.priceMonthly != null ? formatPlanPrice(plan.priceMonthly, currency) : 'the listed price';
  return {
    title: `Change Plan To ${plan.name}`,
    message: `This subscribes ${tenantName} to the ${plan.name} plan at ${price} per user / month, billed to your MSP account. This is a real billing change.`,
  };
}

export const READINESS_CHECKS: { key: keyof TenantReadiness; label: string }[] = [
  { key: 'verified', label: 'Domain Verified' },
  { key: 'serviceUser', label: 'Service User' },
  { key: 'webhookEvents', label: 'Events Webhook' },
  { key: 'webhookNotif', label: 'Notifications Webhook' },
  { key: 'telegram', label: 'Telegram' },
];

export function readinessChecks(readiness: TenantReadiness) {
  return READINESS_CHECKS.map((c) => ({ ...c, ok: !!readiness[c.key] }));
}

export function readinessPassed(readiness: TenantReadiness | undefined): number {
  return readiness ? readinessChecks(readiness).filter((c) => c.ok).length : -1;
}

const EXPIRY_WARNING_MS = 30 * 86_400_000;

export type CredentialState = 'expiring' | 'ok' | 'none';

export function tenantCredentialState(t: Pick<MspTenant, 'hasApiToken' | 'serviceUser'>, now = Date.now()): CredentialState {
  const expires = t.serviceUser?.expiresAt ? new Date(t.serviceUser.expiresAt).getTime() : NaN;
  if (expires < now + EXPIRY_WARNING_MS) return 'expiring';
  return t.hasApiToken ? 'ok' : 'none';
}

export function fleetServiceUserState(su: FleetReportTenant['serviceUser'], now = Date.now()): CredentialState {
  if (!su.ok) return 'none';
  const expires = su.expiresAt ? new Date(su.expiresAt).getTime() : NaN;
  return expires < now + EXPIRY_WARNING_MS ? 'expiring' : 'ok';
}

export function daysUntil(iso: string, now = Date.now()): number {
  return Math.max(0, Math.round((new Date(iso).getTime() - now) / 86_400_000));
}

export function tenantMatches(t: Pick<MspTenant, 'name' | 'domain'>, query: string): boolean {
  const q = query.toLowerCase().trim();
  if (!q) return true;
  return (t.name || '').toLowerCase().includes(q) || (t.domain || '').toLowerCase().includes(q);
}

export function switchIdFor(t: Pick<MspTenant, 'id' | 'domain'>, switcher: MspSwitcherItem[]): string {
  const item = switcher.find((x) => x.id === t.id || x.accountId === t.id || (!!x.domain && x.domain === t.domain));
  return item ? item.id : t.id;
}

export function groupsNotAdded<T extends { id: string }>(groups: T[] | undefined, added: { id: string }[]): T[] | undefined {
  return groups?.filter((g) => !added.some((a) => a.id === g.id));
}

const TENANT_DOMAIN_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

export const normalizeTenantDomain = (domain: string) => domain.trim().toLowerCase();
export const isValidTenantDomain = (domain: string) => TENANT_DOMAIN_RE.test(normalizeTenantDomain(domain));

export interface SetupResult {
  provisioned: boolean | null;
  seeded: boolean | null;
  notifications: boolean | null;
  events: boolean | null;
}

export function incompleteSetupSteps(setup: SetupResult | undefined): string[] {
  if (!setup) return [];
  const failed: string[] = [];
  if (setup.provisioned === false) failed.push('Create Managed Service User');
  if (setup.seeded === false) failed.push('Sync Settings From Defaults');
  if (setup.notifications === false) failed.push('Configure Account Notifications In NetBird');
  if (setup.events === false) failed.push('Configure Activity Events In NetBird');
  return failed;
}

export function setupIncompleteMessage(steps: string[]): string {
  return `The tenant was created, but these setup steps did not complete: ${steps.join(', ')}. Re-run them with Settings Sync and Tenant API Access in the tenant's menu, and with the Webhook buttons in Settings.`;
}

export function isReferenceOnlyDriftRow(row: Pick<TenantDriftItem, 'key' | 'main'>): boolean {
  return !row.key.startsWith('nb.') && (row.key.toLowerCase().includes('token') || row.main === '-');
}

export function isDriftInSync(items: TenantDriftItem[]): boolean {
  const compared = items.filter((row) => !isReferenceOnlyDriftRow(row));
  return compared.length > 0 && compared.every((row) => row.match);
}

export function isPlausibleEmail(s: unknown): boolean {
  if (typeof s !== 'string' || s.length > 254) return false;
  if (/\s/.test(s)) return false;
  const at = s.indexOf('@');
  if (at < 1 || at !== s.lastIndexOf('@')) return false;
  const domain = s.slice(at + 1);
  const dot = domain.indexOf('.', 1);
  return dot !== -1 && dot < domain.length - 1;
}

export const INVALID_EMAIL_TEXT = 'Enter a valid email address.';

export function addDigestEmail(emails: string[], draft: string): { emails: string[]; error: string } {
  const value = draft.trim();
  if (!value) return { emails, error: '' };
  if (!isPlausibleEmail(value)) return { emails, error: INVALID_EMAIL_TEXT };
  return { emails: emails.includes(value) ? emails : [...emails, value], error: '' };
}

export function isDigestDirty(form: MspDigestConfig, saved: MspDigestConfig): boolean {
  return (
    form.enabled !== saved.enabled ||
    form.day !== saved.day ||
    form.hour !== saved.hour ||
    form.telegram !== saved.telegram ||
    form.emails.length !== saved.emails.length ||
    form.emails.some((email, i) => email !== saved.emails[i])
  );
}

export interface DigestFormState {
  edited: MspDigestConfig | null;
  latest: MspDigestConfig | undefined;
  emailDraft: string;
  saving: boolean;
  fetching: boolean;
}

export function hasUnsavedDigestChanges(s: DigestFormState): boolean {
  return !!s.emailDraft.trim() || (!!s.edited && !!s.latest && isDigestDirty(s.edited, s.latest));
}

export function canSendDigest(s: DigestFormState): boolean {
  return !!s.latest && !s.saving && !s.fetching && !hasUnsavedDigestChanges(s);
}

export function digestSendText(result: MspDigestSendResult): string {
  if (!result.telegram && result.emails === 0) return 'Nothing was sent. Turn on Telegram or add an email.';
  return `Sent: Telegram ${result.telegram ? 'yes' : 'no'}, ${result.emails} email${result.emails === 1 ? '' : 's'}`;
}

export function fleetClientsText(t: Pick<FleetReportTenant, 'peers' | 'versions'>): string {
  if (t.peers.total === 0) return 'No peers';
  return t.versions.outdated > 0 ? `${t.versions.outdated} outdated` : 'up to date';
}
