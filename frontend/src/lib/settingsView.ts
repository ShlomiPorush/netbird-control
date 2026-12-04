import type {
  AppConfig, ApproverConfigInput, ApproverDelegate, EdrAutoBypassRule, EdrBypassOs, FeaturePermsConfig, FeaturePermUser,
  NetbirdNbSettings, SmtpConfigInput, TelegramApprover, TelegramCategory, TelegramInput,
} from './types';

export type SettingsSection =
  | 'general' | 'netbird' | 'netbird-settings' | 'webhook' | 'telegram' | 'smtp' | 'approver' | 'permissions'
  | 'remote-access' | 'api-keys' | 'security' | 'retention' | 'tenant-defaults' | 'backup';

export const SETTINGS_SECTIONS: { key: SettingsSection; label: string }[] = [
  { key: 'general', label: 'General' },
  { key: 'netbird', label: 'NetBird API' },
  { key: 'netbird-settings', label: 'NetBird Settings' },
  { key: 'webhook', label: 'Webhook' },
  { key: 'telegram', label: 'Telegram' },
  { key: 'smtp', label: 'Email (SMTP)' },
  { key: 'approver', label: 'Approvals' },
  { key: 'permissions', label: 'Permissions' },
  { key: 'remote-access', label: 'Remote Access' },
  { key: 'api-keys', label: 'API Keys' },
  { key: 'security', label: 'Security' },
  { key: 'retention', label: 'Data Retention' },
  { key: 'tenant-defaults', label: 'Tenant Defaults' },
  { key: 'backup', label: 'Backup & Restore' },
];

export const TENANT_SECTIONS: SettingsSection[] = ['netbird-settings', 'webhook', 'telegram', 'retention'];

const MOVED_TO_OPERATIONS = new Set(['access', 'profiles', 'blocklist', 'filtering']);

const isSettingsSection = (v: string | null): v is SettingsSection => !!v && SETTINGS_SECTIONS.some((s) => s.key === v);

export function movedSettingsTab(tab: string | null): string | null {
  return tab && MOVED_TO_OPERATIONS.has(tab) ? tab : null;
}

export function defaultSection(inTenant: boolean): SettingsSection {
  return inTenant ? 'webhook' : 'general';
}

export function acceptedSection(tab: string | null, inTenant: boolean): SettingsSection | null {
  if (!isSettingsSection(tab)) return null;
  return !inTenant || TENANT_SECTIONS.includes(tab) ? tab : null;
}

export function visibleSections(inTenant: boolean, isMsp: boolean): SettingsSection[] {
  return SETTINGS_SECTIONS
    .map((s) => s.key)
    .filter((key) => (inTenant ? TENANT_SECTIONS.includes(key) : key !== 'tenant-defaults' || isMsp));
}

export function activeSection(requested: SettingsSection, inTenant: boolean, isMsp: boolean): SettingsSection {
  const visible = visibleSections(inTenant, isMsp);
  return visible.includes(requested) ? requested : visible[0];
}

export function sectionLabel(key: SettingsSection): string {
  return SETTINGS_SECTIONS.find((s) => s.key === key)?.label ?? key;
}

export function typedSecret(value: string): string | undefined {
  return value.trim() || undefined;
}

export function templatePreview(template: string): string {
  const tpl = template.trim() || '{resource} Policy';
  return tpl.replace(/\{resource\}/gi, 'DC').replace(/\{protocol\}/gi, 'TCP');
}

export function sharedTemplatePreview(template: string): string {
  const tpl = template.trim() || '{service}';
  return tpl.replace(/\{service\}/gi, 'Adgar Host1').replace(/\{resource\}/gi, 'Adgar Networks').replace(/\{protocol\}/gi, 'TCP');
}

export function insertToken(text: string, start: number, end: number, token: string): { text: string; caret: number } {
  return { text: text.slice(0, start) + token + text.slice(end), caret: start + token.length };
}

const GENERAL_KEYS: (keyof AppConfig)[] = [
  'appName', 'timeZone', 'dateFormat', 'hour12', 'showResourceGroups', 'policyNameTemplate', 'policyNameTemplateShared', 'proxyDefaultDomain',
];

export function generalForm(saved: AppConfig): AppConfig {
  return Object.fromEntries(GENERAL_KEYS.map((k) => [k, saved[k]])) as unknown as AppConfig;
}

export function generalPayload(form: AppConfig): AppConfig {
  return {
    ...generalForm(form),
    appName: form.appName.trim(),
    policyNameTemplate: form.policyNameTemplate.trim(),
    policyNameTemplateShared: form.policyNameTemplateShared.trim(),
  };
}

export function generalDirty(form: AppConfig, saved: AppConfig | undefined): boolean {
  if (!saved) return false;
  const next = generalPayload(form);
  return GENERAL_KEYS.some((k) => next[k] !== saved[k]);
}

export function telegramPayload(form: {
  enabled: boolean; chatId: string; categories: Record<string, TelegramCategory>; netbirdEvents: string[]; token: string; tenantActivity: boolean;
}, inTenant: boolean): TelegramInput {
  return {
    enabled: form.enabled,
    chatId: form.chatId.trim(),
    categories: form.categories,
    netbirdEvents: form.netbirdEvents,
    token: typedSecret(form.token),
    ...(inTenant ? {} : { tenantActivity: form.tenantActivity }),
  };
}

export function telegramTopicNames(app: { key: string; label: string }[], netbird: { key: string; label: string }[]): Record<string, string> {
  const names: Record<string, string> = {};
  app.forEach((c) => { names[c.key] = c.label; });
  netbird.forEach((c) => { names[c.key] = `NetBird · ${c.label}`; });
  return names;
}

export function smtpPayload(form: {
  enabled: boolean; host: string; port: string; secure: boolean; user: string; from: string; pass: string; complianceBlockedEmail: boolean; signInEmail: boolean;
}): SmtpConfigInput {
  return {
    enabled: form.enabled,
    host: form.host.trim(),
    port: Number(form.port) || 587,
    secure: form.secure,
    user: form.user.trim(),
    from: form.from.trim(),
    pass: typedSecret(form.pass),
    complianceBlockedEmail: form.complianceBlockedEmail,
    signInEmail: form.signInEmail,
  };
}

export interface UserOption { id: string; name: string; email: string }
export interface DelegateRow { userId: string; from: string; until: string; user?: ApproverDelegate['user'] }
export interface ApproverRow { telegramId: string; userId: string }

export function delegateUser(row: DelegateRow, users: UserOption[]): ApproverDelegate['user'] | null {
  if (row.user && (row.userId ? row.user.id === row.userId : !row.user.id && !!row.user.email)) return row.user;
  if (!row.userId) return null;
  const u = users.find((x) => x.id === row.userId);
  return { id: row.userId, email: u?.email || '', name: u?.name || '' };
}

export function delegationActive(row: { from: string; until: string }, todayKey: string): boolean {
  return !!row.from && !!row.until && row.from <= todayKey && todayKey <= row.until;
}

export function approvalsPayload(form: { groupIds: string[]; chatId: string; approvers: ApproverRow[]; delegates: DelegateRow[] }, users: UserOption[]):
  { error: string } | { payload: ApproverConfigInput } {
  const telegramApprovers: TelegramApprover[] = form.approvers
    .filter((a) => a.telegramId.trim() && a.userId)
    .map((a) => {
      const u = users.find((x) => x.id === a.userId);
      return { telegramId: a.telegramId.trim(), userId: a.userId, name: u?.name || '', email: u?.email || '' };
    });
  if (form.delegates.some((d) => delegateUser(d, users) && d.from && d.until && d.from > d.until)) {
    return { error: 'A delegation ends before it starts - fix the dates.' };
  }
  const delegates = form.delegates
    .filter((d) => delegateUser(d, users) && d.from && d.until && d.from <= d.until)
    .map((d) => ({ user: delegateUser(d, users)!, from: d.from, until: d.until }));
  return { payload: { groupIds: form.groupIds, telegramChatId: form.chatId.trim(), telegramApprovers, delegates } };
}

export type PermSelection = Record<string, { userIds: string[]; groupIds: string[] }>;

export function permissionsPayload(keys: string[], selection: PermSelection, users: { id: string; email?: string; name?: string }[], loaded: Map<string, FeaturePermUser>): FeaturePermsConfig {
  const cfg: FeaturePermsConfig = {};
  for (const key of keys) {
    const s = selection[key] || { userIds: [], groupIds: [] };
    cfg[key] = {
      users: s.userIds.map((id) => {
        const u = users.find((x) => x.id === id);
        if (u) return { id: u.id, email: u.email || '', name: u.name || u.email || u.id };
        return loaded.get(id) || { id, email: '', name: id };
      }),
      groupIds: s.groupIds,
    };
  }
  return cfg;
}

export function resolvedIds(ids: string[], known: Set<string>): string[] {
  return ids.filter((id) => known.has(id));
}

export function mergeSelection(previous: string[], nextResolved: string[], known: Set<string>): string[] {
  const next = new Set(nextResolved);
  const kept = previous.filter((id) => !known.has(id) || next.has(id));
  return [...kept, ...nextResolved.filter((id) => !previous.includes(id))];
}

export type AutoUpdateMethod = 'disabled' | 'latest' | 'custom';

export function autoUpdateState(value: string): { method: AutoUpdateMethod; version: string } {
  const method: AutoUpdateMethod = !value || value === 'disabled' ? 'disabled' : value === 'latest' ? 'latest' : 'custom';
  return { method, version: method === 'custom' && value !== 'custom' ? value : '' };
}

export function autoUpdateFromVersion(version: string): string {
  return version === '' ? 'custom' : version;
}

export const DAY_SECONDS = 86400;
export const HOUR_SECONDS = 3600;

export function durationParts(seconds: number): { value: number; unit: number } {
  const unit = seconds > 0 && seconds % DAY_SECONDS === 0 ? DAY_SECONDS : HOUR_SECONDS;
  return { value: seconds > 0 ? Math.round(seconds / unit) : 0, unit };
}

export function addTag(values: string[], draft: string): string[] {
  const v = draft.trim();
  return v && !values.includes(v) ? [...values, v] : values;
}

export function jwtClaim(value: string): string {
  return value.replace(/ /g, '');
}

export function mfaPatch(on: boolean): Partial<NetbirdNbSettings> {
  return on ? { mfa_enabled: true } : { mfa_enabled: false, mfa_remember_browser: false };
}

export function sessionExpiryPatch(on: boolean): Partial<NetbirdNbSettings> {
  return on ? { peer_login_expiration_enabled: true } : { peer_login_expiration_enabled: false, peer_inactivity_expiration_enabled: false };
}

export function trafficEventsPatch(on: boolean): Partial<NetbirdNbSettings> {
  return on ? { network_traffic_logs_enabled: true } : { network_traffic_logs_enabled: false, network_traffic_packet_counter_enabled: false };
}

export function hostnameCollisionOption(value: boolean | null | undefined): 'unmanaged' | 'on' | 'off' {
  return value == null ? 'unmanaged' : value ? 'on' : 'off';
}

export function hostnameCollisionValue(option: string): boolean | null {
  return option === 'unmanaged' ? null : option === 'on';
}

export function notifEndpoint(endpoint: string): string {
  return endpoint.replace('/api/webhook', '/api/integrations/netbird-notifications');
}

export function isTenantEndpoint(endpoint: string): boolean {
  return /\/api\/webhook\/t\//.test(endpoint);
}

export function eventsConfirmText(isTenant: boolean): string {
  return 'This creates or updates the Generic HTTP event-streaming integration in the current NetBird account, pointed at this app’s activity events endpoint. '
    + (isTenant
      ? 'The events ingest token is regenerated.'
      : 'The events ingest token is regenerated, unless it is managed by the WEBHOOK_AUTH_TOKEN environment variable (in which case the existing token is reused).');
}

export function silenceDraft(draft: string | null, saved: number | null): { value: string; valid: boolean; dirty: boolean; parsed: number } {
  const value = draft ?? String(saved ?? '');
  const parsed = /^\d+$/.test(value.trim()) ? Number(value) : NaN;
  const valid = Number.isInteger(parsed) && parsed >= 0 && parsed <= 168;
  return { value, valid, parsed, dirty: draft !== null && valid && parsed !== saved };
}

export const RETENTION_WARN_DAYS = 730;

export function retentionHint(days: number): string {
  return days >= 365 ? `≈ ${(days / 365).toFixed(1)} year(s). ` : days >= 30 ? `≈ ${Math.round(days / 30)} month(s). ` : '';
}

export function retentionWarn(days: number): boolean {
  return days > 0 && days < RETENTION_WARN_DAYS;
}

export function emailList(text: string): string[] {
  return text.split(',').map((x) => x.trim()).filter(Boolean);
}

export function workEndOption(workEnd: number): string {
  return String(workEnd === 24 ? 0 : workEnd);
}

export function workEndValue(option: string): number {
  return Number(option) === 0 ? 24 : Number(option);
}

export function toggleDay(days: number[], day: number): number[] {
  return days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
}

export function nonNegative(value: string): number {
  return Math.max(0, Number(value) || 0);
}

export function freeOs<T extends { value: EdrBypassOs }>(rules: EdrAutoBypassRule[], options: T[]): T[] {
  const used = new Set(rules.map((r) => r.os));
  return options.filter((o) => !used.has(o.value));
}

export function edrDays(value: string): number {
  return Math.min(365, Math.max(1, Number(value) || 1));
}
