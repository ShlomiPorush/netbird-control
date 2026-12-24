import type {
  AccessProfile, Automation, AutomationInput, AutomationKind, AutomationRun, AutomationRunResult, AutomationTestResult, DeleteChoice, DryRunAction, DryRunResult, PortSourceTest,
} from './types';

export type Tone = 'ok' | 'warn' | 'err';
export type BadgeVariant = 'gray' | 'green' | 'red' | 'yellow' | 'blue' | 'blue-darker';
export type IntervalUnit = 'm' | 'h' | 'd';

export function relTime(iso: string | null, now = Date.now()): string {
  if (!iso) return 'never';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '-';
  const s = Math.floor((now - t) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function scheduleLabel(min: number): string {
  if (!min) return 'Manual';
  if (min % 1440 === 0) return `Every ${min / 1440}d`;
  if (min % 60 === 0) return `Every ${min / 60}h`;
  return `Every ${min}m`;
}

export function statusVariant(status: string): BadgeVariant {
  if (status === 'ok') return 'green';
  if (status === 'error') return 'red';
  if (status === 'running' || status === 'warning') return 'yellow';
  return 'gray';
}

export function statusLabel(status: string): string {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : '';
}

export function statusSortKey(a: Automation): string {
  return `${a.enabled ? 'a' : 'b'}:${a.lastStatus || ''}`;
}

const ALREADY_RUNNING: { text: string; tone: Tone } = { text: 'A sync is already running. Try again in a minute.', tone: 'warn' };

export function portRunSummary(r: AutomationRunResult): { text: string; tone: Tone } {
  if (!r.status) return ALREADY_RUNNING;
  if (r.status === 'error') return { text: `Error: ${r.error}`, tone: 'err' };
  const changed = r.created || r.disabled || r.updated;
  const counts = changed ? `Opened ${r.created ?? 0}, closed ${r.disabled ?? 0}, updated ${r.updated ?? 0}` : 'No changes';
  return { text: r.error ? `${counts} - ${r.error}` : counts, tone: r.status === 'warning' ? 'warn' : 'ok' };
}

export function portRunChips(r: AutomationRun): { label: string; variant: BadgeVariant }[] {
  const chips: { label: string; variant: BadgeVariant }[] = [];
  if (r.created) chips.push({ label: `${r.created} Opened`, variant: 'green' });
  if (r.disabled) chips.push({ label: `${r.disabled} Closed`, variant: 'red' });
  if (r.updated) chips.push({ label: `${r.updated} Updated`, variant: 'blue' });
  if (r.skipped) chips.push({ label: `${r.skipped} Already Open`, variant: 'gray' });
  if (r.conflicts) chips.push({ label: `${r.conflicts} Need Fixing`, variant: 'yellow' });
  if (r.failed) chips.push({ label: `${r.failed} Failed`, variant: 'red' });
  return chips;
}

export function runSummary(r: AutomationRunResult): { text: string; tone: Tone } {
  if (!r.status) return ALREADY_RUNNING;
  if (r.status === 'error') return { text: `Error: ${r.error}`, tone: 'err' };
  const counts = `Created ${r.created ?? 0}, adopted ${r.adopted ?? 0}, updated ${r.updated ?? 0}, disabled ${r.disabled ?? 0}, conflicts ${r.conflicts ?? 0}, blocked ${r.blocked ?? 0}, failed ${r.failed ?? 0}`
    + ((r.profiled ?? 0) > 0 ? `, profiled ${r.profiled}` : '');
  const warn = r.status === 'warning' && r.error;
  return { text: warn ? `${counts} - ${r.error}` : counts, tone: warn || r.failed ? 'warn' : 'ok' };
}

export function runChips(r: AutomationRun): { label: string; variant: BadgeVariant }[] {
  const chips: { label: string; variant: BadgeVariant }[] = [];
  if (r.created) chips.push({ label: `${r.created} Created`, variant: 'green' });
  if (r.adopted) chips.push({ label: `${r.adopted} Adopted`, variant: 'blue' });
  if (r.updated) chips.push({ label: `${r.updated} Updated`, variant: 'green' });
  if (r.disabled) chips.push({ label: `${r.disabled} Disabled`, variant: 'gray' });
  if (r.conflicts) chips.push({ label: `${r.conflicts} Conflicts`, variant: 'yellow' });
  if (r.blocked) chips.push({ label: `${r.blocked} Blocked`, variant: 'yellow' });
  if (r.skipped) chips.push({ label: `${r.skipped} Skipped`, variant: 'gray' });
  if (r.failed) chips.push({ label: `${r.failed} Failed`, variant: 'red' });
  return chips;
}

export const EMPTY_AUTOMATION: AutomationInput = {
  kind: 'addresses', name: '', enabled: true, endpointUrl: '', authType: 'none', authHeader: '', secret: '', sourceFormat: 'json', namePrefix: '',
  itemsPath: '', addressField: '', nameField: '', descriptionField: '', portField: '', siteField: '',
  networkId: '', profileIds: [], intervalMinutes: 60, waitMinutes: 1, removalMode: 'disable',
  siteNetworks: {}, maxClosePercent: 20,
};

export function toInput(a: Automation): AutomationInput {
  return {
    kind: a.kind, name: a.name, enabled: a.enabled, endpointUrl: a.endpointUrl, authType: a.authType, authHeader: a.authHeader, secret: '',
    sourceFormat: a.sourceFormat, namePrefix: a.namePrefix, itemsPath: a.itemsPath, addressField: a.addressField, nameField: a.nameField,
    descriptionField: a.descriptionField, portField: a.portField, siteField: a.siteField, networkId: a.networkId, profileIds: a.profileIds,
    intervalMinutes: a.intervalMinutes, waitMinutes: a.waitMinutes, removalMode: a.removalMode,
    siteNetworks: a.siteNetworks, maxClosePercent: a.maxClosePercent,
  };
}

export function splitInterval(min: number): { value: number; unit: IntervalUnit } {
  if (min && min % 1440 === 0) return { value: min / 1440, unit: 'd' };
  if (min && min % 60 === 0) return { value: min / 60, unit: 'h' };
  return { value: min, unit: 'm' };
}

const UNIT_MIN: Record<IntervalUnit, number> = { m: 1, h: 60, d: 1440 };

export function intervalMinutes(value: number, unit: IntervalUnit): number {
  return Math.max(0, Math.round(value)) * UNIT_MIN[unit];
}

export function liveProfileIds(ids: number[], current: AccessProfile[] | null): number[] {
  return current ? ids.filter((id) => current.some((p) => p.id === id)) : ids;
}

export const DEFAULT_INTERVAL: Record<AutomationKind, number> = { addresses: 60, ports: 15 };

export function deleteChoices(kind: AutomationKind, deletable: number | undefined): { value: DeleteChoice; text: string; ready: boolean }[] {
  if (kind === 'ports') {
    return [
      { value: 'keep', text: 'Keep the ports open. Nothing is synced anymore.', ready: true },
      { value: 'delete', text: 'Close the ports and delete the resources it created. Ports and resources that something else uses stay.', ready: true },
    ];
  }
  const count = deletable === undefined ? '' : ` (${deletable})`;
  return [
    { value: 'keep', text: 'Keep the resources. People keep their access, and nothing is synced anymore.', ready: true },
    { value: 'delete', text: `Delete the resources${count}. People lose access to them right away. Resources that something else uses stay.`, ready: deletable !== undefined },
  ];
}

export function usesSites(f: Pick<AutomationInput, 'kind' | 'sourceFormat' | 'siteField'>): boolean {
  return f.kind === 'ports' && f.sourceFormat !== 'text' && !!f.siteField.trim();
}

export function automationPayload(form: AutomationInput, profileIds: number[], value: number, unit: IntervalUnit): AutomationInput {
  return {
    ...form,
    profileIds: form.kind === 'ports' ? profileIds.slice(0, 1) : profileIds,
    maxClosePercent: form.removalMode === 'none' ? EMPTY_AUTOMATION.maxClosePercent : form.maxClosePercent,
    intervalMinutes: intervalMinutes(value, unit),
  };
}

export function automationFormError(f: AutomationInput): string {
  if (!f.name.trim()) return 'Name is required.';
  if (!f.endpointUrl.trim()) return 'Endpoint URL is required.';
  if (f.sourceFormat !== 'text' && !f.addressField.trim()) return 'Set the address field.';
  if (f.kind === 'ports' && f.sourceFormat !== 'text' && !f.portField.trim()) return 'Set the port field.';
  if (f.kind === 'addresses' && !f.networkId) return 'Choose a target network.';
  if (f.kind === 'ports' && !f.profileIds.length) return 'Choose an Access Profile.';
  if (!Number.isInteger(f.waitMinutes) || f.waitMinutes < 1) return 'Set the wait for another sync to a whole number of minutes, 1 or more.';
  const limitOk = Number.isInteger(f.maxClosePercent) && f.maxClosePercent >= 1 && f.maxClosePercent <= 100;
  return f.removalMode === 'none' || limitOk ? '' : 'Set the removal limit to a whole number from 1 to 100.';
}

export const DRY_ACTION_META: Record<string, { label: string; variant: BadgeVariant }> = {
  create: { label: 'Create', variant: 'green' },
  adopt: { label: 'Adopt', variant: 'blue-darker' },
  update: { label: 'Update', variant: 'blue-darker' },
  're-enable': { label: 'Re-Enable', variant: 'green' },
  profile: { label: 'Attach Profile', variant: 'blue-darker' },
  delete: { label: 'Delete', variant: 'red' },
  disable: { label: 'Disable', variant: 'yellow' },
  conflict: { label: 'Conflict', variant: 'red' },
  overlap: { label: 'Would Fail', variant: 'red' },
  blocked: { label: 'Blocked', variant: 'yellow' },
  skip: { label: 'Skip', variant: 'gray' },
  keep: { label: 'Keep', variant: 'gray' },
  unchanged: { label: 'Unchanged', variant: 'gray' },
};

export const DRY_ACTION_ORDER = ['update', 'create', 'adopt', 're-enable', 'profile', 'delete', 'disable', 'conflict', 'overlap', 'blocked', 'skip', 'keep', 'unchanged'];

const NO_CHANGE_ACTIONS = new Set(['skip', 'keep', 'unchanged']);

export function dryActionLabel(action: string): string {
  return DRY_ACTION_META[action]?.label || action;
}

export function dryRunNoChanges(result: DryRunResult): boolean {
  return !result.emptySource && !result.detaching && Object.entries(result.summary).every(([action, n]) => !n || NO_CHANGE_ACTIONS.has(action));
}

export function dryRunRows(result: DryRunResult, filter: string | null, q: string): DryRunAction[] {
  const query = q.toLowerCase().trim();
  const ordered = DRY_ACTION_ORDER.flatMap((k) => result.actions.filter((a) => a.action === k));
  return ordered.filter((a) =>
    (!filter || a.action === filter)
    && (!query
      || [a.name, a.address, a.description, a.current?.name, a.note].some((v) => (v || '').toLowerCase().includes(query))));
}

export function dryRunCsv(result: DryRunResult): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['Action,Name,Address,Description,Current Name,Current Address,Current State,Note'];
  for (const a of result.actions) {
    lines.push([
      dryActionLabel(a.action), a.name, a.address, a.description || '',
      a.current?.name || '', a.current?.address || '',
      a.current ? (a.current.enabled === false ? 'disabled' : 'enabled') : '',
      a.note,
    ].map(esc).join(','));
  }
  return '﻿' + lines.join('\r\n');
}

export function dryRunFileName(automationName: string, now = new Date()): string {
  return `dry-run-${automationName.replace(/[^\w.-]+/g, '_')}-${now.toISOString().slice(0, 10)}.csv`;
}

export function sourceSettings(f: AutomationInput): string {
  return JSON.stringify([
    f.kind, f.endpointUrl, f.authType, f.authHeader, f.secret, f.sourceFormat, f.namePrefix, f.itemsPath,
    f.nameField, f.addressField, f.descriptionField, f.portField, f.siteField,
    f.kind === 'addresses' && f.networkId,
  ]);
}

export function siteNames(siteNetworks: Record<string, string>, test: PortSourceTest | null): string[] {
  return [...new Set([...Object.keys(siteNetworks), ...(test?.sites || [])])].sort();
}

export function isPortTest(r: AutomationTestResult | PortSourceTest): r is PortSourceTest {
  return 'kind' in r;
}

export type StepStatus = 'ok' | 'fail' | 'warn' | 'skip';
const STAGE_ORDER = ['request', 'parse', 'items', 'map'];

export function buildSteps(r: AutomationTestResult): { label: string; status: StepStatus; detail?: string }[] {
  const failIdx = r.error ? Math.max(0, STAGE_ORDER.indexOf(r.stage || 'request')) : -1;
  const stat = (i: number): 'ok' | 'fail' | 'skip' => (failIdx === -1 || i < failIdx) ? 'ok' : i === failIdx ? 'fail' : 'skip';
  return [
    { label: 'Reach the endpoint', status: stat(0), detail: typeof r.httpStatus === 'number' ? `HTTP ${r.httpStatus}` : (stat(0) === 'fail' ? r.error : undefined) },
    { label: 'Read the response', status: stat(1), detail: stat(1) === 'fail' ? r.error : undefined },
    { label: 'Find the list of items', status: stat(2), detail: r.itemsFound != null ? `${r.itemsFound} found` : (stat(2) === 'fail' ? r.error : undefined) },
    {
      label: 'Map IP addresses',
      status: failIdx === -1 ? ((r.invalid || r.blocked) ? 'warn' : 'ok') : stat(3),
      detail: failIdx === -1
        ? `${r.valid} valid${r.invalid ? `, ${r.invalid} invalid` : ''}${r.blocked ? `, ${r.blocked} blocked` : ''}`
        : (stat(3) === 'fail' ? r.error : undefined),
    },
  ];
}

export function testBanner(r: AutomationTestResult): { tone: 'error' | 'warning' | 'success'; title: string; sub: string } {
  const syncable = (r.valid ?? 0) - (r.blocked ?? 0);
  const readySub = `${syncable} address(es) ready to sync${r.blocked ? ` · ${r.blocked} blocked` : ''}`;
  if (r.error) return { tone: 'error', title: "Couldn't read the source", sub: r.error };
  if (r.invalid || r.blocked || r.duplicateAddresses) return { tone: 'warning', title: 'Connected - a few things need attention', sub: readySub };
  return { tone: 'success', title: 'All good!', sub: readySub };
}

export function addressSuggestions(r: AutomationTestResult): string[] {
  const needsHelp = !!r.error || r.valid === 0 || !!r.invalid;
  return needsHelp ? (r.availableFields || []).filter((f) => /ip|addr|host/i.test(f)).slice(0, 4) : [];
}
