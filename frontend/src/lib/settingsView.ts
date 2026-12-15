import type {
  AppConfig, ApproverConfigInput, ApproverDelegate, EdrAutoBypassRule, EdrBypassOs, FeaturePermsConfig, FeaturePermUser,
  InternalBackupRestoreResult, NetbirdNbSettings, SmtpConfigInput, TelegramApprover, TelegramCategory, TelegramInput,
} from './types';
import type { ApiKey, BrowserStatus, ConnectionSettings, CreatedResource, CreateResourcesConfig, RemoteAccessConfig, TargetProtocol, UserNameMode } from './remoteAccess';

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

export const CREATE_DEFAULTS: CreateResourcesConfig = { enabled: false, networkId: '', profileId: 0, groupId: '', max: 50 };

const crKey = (c: CreateResourcesConfig) => JSON.stringify([!!c.enabled, Number(c.profileId) || 0, Number(c.max)]);

export function crChanged(current: CreateResourcesConfig, saved: CreateResourcesConfig | null): boolean {
  return crKey(current) !== crKey(saved || CREATE_DEFAULTS);
}

export function hostKeysPayload(keys: { address: string; key: string }[]): Record<string, string> {
  return Object.fromEntries(keys.filter((k) => k.address.trim() && k.key.trim()).map((k) => [k.address.trim(), k.key.trim()]));
}

export function remoteSavePayload(form: RemoteAccessConfig, keys: { address: string; key: string }[], savedCr: CreateResourcesConfig | null) {
  const cr = form.createResources || CREATE_DEFAULTS;
  return {
    enabled: form.enabled, allowAll: form.allowAll, guacdHost: form.guacdHost, guacdPort: Number(form.guacdPort),
    namesGuacdHost: form.namesGuacdHost, namesGuacdPort: Number(form.namesGuacdPort),
    networks: form.networks, maxSessionsPerUser: Number(form.maxSessionsPerUser), maxSessionsTotal: Number(form.maxSessionsTotal),
    idleTimeoutMin: Number(form.idleTimeoutMin), maxDurationHours: Number(form.maxDurationHours), holdHours: Number(form.holdHours),
    clipboard: form.clipboard, sshHostKeys: hostKeysPayload(keys),
    rdp: form.rdp, ssh: { ...form.ssh, fontSize: Number(form.ssh.fontSize) },
    ...(crChanged(cr, savedCr) ? { createResources: { enabled: cr.enabled, profileId: Number(cr.profileId) || 0, max: Number(cr.max) } } : {}),
  };
}

export const SCREEN_SIZES = ['1280x720', '1280x1024', '1600x900', '1920x1080', '1920x1200', '2560x1440', '3840x2160'];
const FIXED_WIDTH = { min: 640, max: 7680 };
const FIXED_HEIGHT = { min: 480, max: 4320 };

export interface ConnectionDraft {
  previous: string;
  server: string;
  size: string;
  width: string;
  height: string;
  userName: UserNameMode;
  customUserName: string;
  domain: string;
  bookmark: boolean;
  bookmarkName: string;
  protocol: TargetProtocol;
  port: string;
}

export function connectionDraft(server = '', c?: ConnectionSettings): ConnectionDraft {
  const size = c?.screen ? `${c.screen.width}x${c.screen.height}` : 'auto';
  return {
    previous: server, server, size: size === 'auto' || SCREEN_SIZES.includes(size) ? size : 'custom',
    width: c?.screen ? String(c.screen.width) : '', height: c?.screen ? String(c.screen.height) : '',
    userName: c?.userName ?? 'ask', customUserName: c?.customUserName ?? '', domain: c?.domain ?? '',
    bookmark: !!c?.bookmark, bookmarkName: c?.bookmark?.name ?? '', protocol: c?.bookmark?.protocol ?? 'rdp', port: String(c?.bookmark?.port ?? 3389),
  };
}

export const validWidth = (value: string) => inRange(value, FIXED_WIDTH) && Number(value) % 4 === 0;
export const validHeight = (value: string) => inRange(value, FIXED_HEIGHT) && Number(value) % 2 === 0;

export const validBookmarkPort = (value: string) => inRange(value, { min: 1, max: 65535 });

export function connectionValid(d: ConnectionDraft): boolean {
  return !!d.server.trim() && (d.size !== 'custom' || (validWidth(d.width) && validHeight(d.height)))
    && (d.userName !== 'custom' || !!d.customUserName.trim())
    && (!d.bookmark || (!!d.bookmarkName.trim() && validBookmarkPort(d.port)));
}

export function connectionPayload(d: ConnectionDraft) {
  const [width, height] = (d.size === 'custom' ? [d.width, d.height] : d.size.split('x')).map(Number);
  return {
    previous: d.previous, server: d.server.trim(), screen: d.size === 'auto' ? null : { width, height },
    userName: d.userName, customUserName: d.userName === 'custom' ? d.customUserName.trim() : '', domain: d.domain.trim(),
    bookmark: d.bookmark ? { name: d.bookmarkName.trim(), protocol: d.protocol, port: Number(d.port) } : null,
  };
}

export const screenText = (screen: ConnectionSettings['screen']) => (screen ? `${screen.width} × ${screen.height}` : 'Automatic');

export function remoteSavedText(removed: number | undefined): string {
  return removed ? `Saved. NetBird updated: ${removed} server(s) taken off the gateways.` : 'Saved.';
}

export function remoteSaveError(status: number | null, message: string): { text: string; refused: boolean } {
  if (status !== null && status !== 502) return { text: message, refused: true };
  return { text: status === 502 ? `${message} The settings were saved; NetBird was not fully updated.` : 'Saving failed.', refused: false };
}

export function browserSaveError(status: number | null, message: string): { text: string; refused: boolean } {
  if (status !== null && status !== 502) return { text: message, refused: true };
  return { text: status === 502 ? `${message} The setting was saved; NetBird was not fully updated.` : "The setting couldn't be saved. Try again.", refused: false };
}

export function crStatus(saved: CreateResourcesConfig | null): 'Not Set Up' | 'On' | 'Off' {
  const s = saved || CREATE_DEFAULTS;
  return !s.networkId || !Number(s.profileId) ? 'Not Set Up' : s.enabled ? 'On' : 'Off';
}

export function crInUse(items: Pick<CreatedResource, 'state'>[]): number {
  return items.filter((i) => ['creating', 'unknown', 'created', 'kept'].includes(i.state)).length;
}

export function digits(value: string): number {
  return Number(value.replace(/\D/g, '')) || 0;
}

export function browserFilesPatch(files: boolean, transfer: boolean): { files: boolean; transfer: boolean } {
  return { files, transfer: files && transfer };
}

export function inRange(value: string, r: { min: number; max: number }): boolean {
  return /^\d+$/.test(value) && Number(value) >= r.min && Number(value) <= r.max;
}

export function validStartPage(value: string): boolean {
  const text = value.trim();
  if (!text) return true;
  try {
    const url = new URL(text);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password && url.href.length <= 2048;
  } catch {
    return false;
  }
}

export function gatewayState(st: BrowserStatus | undefined, loading: boolean): { tone: 'ok' | 'warn' | 'bad' | 'unknown'; label: string; detail?: string } {
  if (!st) return { tone: 'unknown', label: loading ? 'Checking...' : 'Status Unavailable' };
  if (!st.enrolled) return { tone: 'bad', label: 'Not Enrolled', detail: 'Create a setup key and start the browser gateway.' };
  if (!st.online) return { tone: 'bad', label: 'Offline', detail: st.reason || undefined };
  if (!st.ready) return { tone: 'warn', label: 'Not Ready', detail: st.reason || undefined };
  return { tone: 'ok', label: 'Ready' };
}

export function deviceCount(n: number): string {
  return `${n} device${n === 1 ? '' : 's'}`;
}

export type KeyDraft = { name: string; scopes: string[]; allowedIps: string; expiresAt: string; replaces?: ApiKey; keepExpiry?: string; expiryTouched?: boolean };

export function localDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dateOf(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getTime() <= now) return '';
  return localDay(d);
}

export function expiryToSend(d: KeyDraft): string | null {
  if (d.keepExpiry && !d.expiryTouched) return d.keepExpiry;
  return d.expiresAt ? new Date(`${d.expiresAt}T23:59:59`).toISOString() : null;
}

export function replaceDraft(k: ApiKey, now = Date.now()): Partial<KeyDraft> {
  const day = dateOf(k.expiresAt, now);
  return { name: k.name, scopes: k.scopes, allowedIps: k.allowedIps.join('\n'), expiresAt: day, keepExpiry: day ? k.expiresAt || undefined : undefined, replaces: k };
}

export function keyStatus(k: Pick<ApiKey, 'revokedAt' | 'expiresAt'>, now = Date.now()): { label: 'Revoked' | 'Expired' | 'Active'; tone: 'gray' | 'red' | 'green' } {
  if (k.revokedAt) return { label: 'Revoked', tone: 'gray' };
  if (k.expiresAt && new Date(k.expiresAt).getTime() <= now) return { label: 'Expired', tone: 'red' };
  return { label: 'Active', tone: 'green' };
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function passphraseError(p: { next: string; confirm: string; current: string; needCurrent: boolean }): string {
  if (p.next.length < 12) return 'Passphrase must be at least 12 characters.';
  if (p.next !== p.confirm) return 'Passphrases do not match.';
  if (p.needCurrent && !p.current) return 'Enter your current passphrase.';
  return '';
}

export function passphraseResultText(mode: string): string {
  return mode === 'set' ? 'Encryption passphrase set.'
    : mode === 'changed' ? 'Passphrase changed.'
      : 'Encryption key reset - existing backups now require the old passphrase.';
}

const sumRows = (tables: Record<string, unknown> | undefined, size: (v: unknown) => number) =>
  Object.values(tables || {}).reduce<number>((n, v) => n + size(v), 0);

export function exportResultText(data: { settings?: Record<string, string>; tables?: Record<string, unknown[]> }): string {
  const tableRows = sumRows(data.tables, (rows) => (Array.isArray(rows) ? rows.length : 0));
  return `Exported ${Object.keys(data.settings || {}).length} settings plus ${tableRows} configuration rows.`;
}

export function importConfirmText(count: number, hasTables: boolean, fileName: string): string {
  return `Overwrite the current configuration with ${count} settings from "${fileName}"?`
    + (hasTables ? ' The configuration tables in the file (Event Filtering, Blocklist, Automations, Recurring Access, Access Profiles, Network Grants, Templates, Cleanup Ignores) are REPLACED - existing rows in these sections are deleted and replaced by the file\'s, across all tenants.' : '')
    + ' Secrets (API tokens, passwords, automation source credentials) are not part of backups and stay untouched.';
}

export function importResultText(result: { imported: number; tables?: Record<string, number>; skipped?: Record<string, number>; skippedSettings?: { key: string; reason: string }[] }): string {
  const tableRows = sumRows(result.tables, (v) => Number(v) || 0);
  const skipped = sumRows(result.skipped, (v) => Number(v) || 0);
  return `Restored ${result.imported} settings`
    + (result.tables && Object.keys(result.tables).length ? ` plus ${tableRows} configuration rows` : '')
    + (skipped ? ` (${skipped} malformed rows skipped)` : '')
    + ' - applied immediately.'
    + (result.skippedSettings?.length ? ` Skipped: ${result.skippedSettings.map((s) => `${s.key} (${s.reason})`).join('; ')}.` : '');
}

export function restoreResultText(result: InternalBackupRestoreResult): string {
  return `Restored ${result.settings} settings plus ${sumRows(result.tables, (v) => Number(v) || 0)} configuration rows - applied immediately.`;
}
