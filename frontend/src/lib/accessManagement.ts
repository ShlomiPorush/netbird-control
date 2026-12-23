import type {
  AccessRequest, AccessRequestStatus, AutoApprovalAccess, GrantTarget, RecurringAccessRule, TemporaryAccessGrant,
} from '@/lib/types';

export type AccessPage = 'requests' | 'grants' | 'review' | 'check';

export const ACCESS_PATHS: Record<AccessPage, string> = {
  requests: '/access/requests',
  grants: '/access/temporary',
  review: '/access/review',
  check: '/access/check',
};

export interface AccessViewer {
  restricted: boolean;
  canApprove: boolean;
  canManageTemp: boolean;
  canCheckAccess: boolean;
  inTenant: boolean;
}

export function accessPages(v: AccessViewer): AccessPage[] {
  const pages: AccessPage[] = [];
  if (v.canApprove && !v.inTenant) pages.push('requests');
  if (!v.restricted || v.canManageTemp) pages.push('grants');
  if (!v.restricted) pages.push('review');
  if (v.canCheckAccess) pages.push('check');
  return pages;
}

export function legacyAccessPath(search: string, allowed: AccessPage[], section?: AccessPage): string {
  const params = new URLSearchParams(search);
  const wanted = section ?? params.get('section');
  params.delete('section');
  const page = allowed.find((p) => p === wanted) ?? allowed[0];
  if (!page) return '/';
  const rest = params.toString();
  return rest ? `${ACCESS_PATHS[page]}?${rest}` : ACCESS_PATHS[page];
}

export type RequestsTab = 'requests' | 'auto' | 'limits';

export function requestsTabs(isAdmin: boolean): RequestsTab[] {
  return isAdmin ? ['requests', 'auto', 'limits'] : ['requests'];
}

export function durationText(min: number): string {
  if (min % 1440 === 0) return `${min / 1440} day${min === 1440 ? '' : 's'}`;
  if (min % 60 === 0) return `${min / 60} hour${min === 60 ? '' : 's'}`;
  return `${min} min`;
}

export function requestedText(r: Pick<AccessRequest, 'requestedMinutes'>): string {
  return r.requestedMinutes ? durationText(r.requestedMinutes) : '-';
}

function grantedMinutes(r: AccessRequest): number | null {
  return r.status === 'approved' && r.approvedMinutes != null ? r.approvedMinutes : null;
}

export function requestForText(r: AccessRequest): string {
  const gm = grantedMinutes(r);
  if (gm != null) return gm === 0 ? 'Unlimited' : durationText(gm);
  return requestedText(r);
}

export function requestForDiffers(r: AccessRequest): boolean {
  const gm = grantedMinutes(r);
  return gm != null && gm !== (r.requestedMinutes || 0);
}

export function requestForSortValue(r: AccessRequest): number {
  const gm = grantedMinutes(r);
  if (gm == null) return r.requestedMinutes || 0;
  return gm === 0 ? Number.MAX_SAFE_INTEGER : gm;
}

export function requestTypeLabel(r: Pick<AccessRequest, 'kind' | 'extendBypass'>): string {
  if (r.kind !== 'bypass') return 'Access';
  return r.extendBypass ? 'Bypass Extension' : 'Bypass';
}

export function requestTypeSortKey(r: AccessRequest): string {
  return `${r.kind}${r.extendBypass ? '-ext' : ''}${r.tempDevice ? '-tmp' : ''}`;
}

export function targetNames(targets: GrantTarget[] | null | undefined): string {
  return (targets || []).map((t) => t.name || t.id).join(', ');
}

export function requestMatches(r: AccessRequest, query: string): boolean {
  const q = query.toLowerCase().trim();
  if (!q) return true;
  return (r.requesterName || '').toLowerCase().includes(q)
    || (r.requesterEmail || '').toLowerCase().includes(q)
    || (r.reason || '').toLowerCase().includes(q)
    || r.targets.some((t) => (t.name || t.id || '').toLowerCase().includes(q));
}

export const REQUEST_STATUS_LABELS: Record<AccessRequestStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  denied: 'Denied',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export const BYPASS_PRESET_MINUTES = [60, 240, 480, 1440, 4320];

export function bypassDurationOptions(requestedMinutes: number, tempDevice: boolean): { value: string; label: string }[] {
  const asRequested = requestedMinutes > 0 && !BYPASS_PRESET_MINUTES.includes(requestedMinutes)
    ? [{ value: String(requestedMinutes), label: `As Requested (${durationText(requestedMinutes)})` }]
    : [];
  return [
    ...asRequested,
    { value: '60', label: '1 Hour' },
    { value: '240', label: '4 Hours' },
    { value: '480', label: '8 Hours' },
    { value: '1440', label: '24 Hours' },
    { value: '4320', label: '3 Days' },
    ...(tempDevice ? [] : [{ value: '0', label: 'Unlimited' }]),
  ];
}

export function initialBypassMinutes(requestedMinutes: number): number {
  return requestedMinutes > 0 ? requestedMinutes : 1440;
}

type ScopedTarget = Pick<GrantTarget, 'type' | 'id' | 'access'>;

export function sameTarget(a: ScopedTarget, b: ScopedTarget): boolean {
  return targetScopeKey(a) === targetScopeKey(b);
}

export function removedTargets(requested: GrantTarget[], granted: GrantTarget[]): GrantTarget[] {
  return requested.filter((r) => !granted.some((t) => sameTarget(t, r)));
}

export function droppedTargets(r: AccessRequest): GrantTarget[] {
  if (r.status !== 'approved' || !r.approvedTargets?.length) return [];
  return removedTargets(r.targets, r.approvedTargets);
}

export function targetScopeKey(t: ScopedTarget): string {
  return `${t.type}:${t.id}:${JSON.stringify(t.access ?? null)}`;
}

export function addUniqueTarget(list: GrantTarget[], t: GrantTarget): GrantTarget[] {
  const key = targetScopeKey(t);
  return list.some((x) => targetScopeKey(x) === key) ? list : [...list, t];
}

export function alsoBlocks(type: GrantTarget['type']): string {
  if (type === 'network') return 'Its resources, and profiles that contain them';
  if (type === 'resource') return 'Its network, and profiles that contain it';
  return '';
}

export function timeLeftText(expiresAt: string, now: number): string {
  let s = Math.floor((new Date(expiresAt).getTime() - now) / 1000);
  if (Number.isNaN(s)) return '-';
  if (s <= 0) return 'expired';
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60);
  if (d) return `${d}d ${h}h left`;
  if (h) return `${h}h ${m}m left`;
  if (m) return `${m}m left`;
  return '<1m left';
}

export function grantIsUrgent(g: Pick<TemporaryAccessGrant, 'status' | 'expiresAt'>, now: number): boolean {
  return g.status === 'active' && new Date(g.expiresAt).getTime() - now < 3600_000;
}

export function grantTimeLeftSortValue(g: Pick<TemporaryAccessGrant, 'status' | 'expiresAt'>): number {
  return g.status === 'active' ? new Date(g.expiresAt).getTime() : 0;
}

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function daysLabel(days: number[]): string {
  if (days.length === 7) return 'Every Day';
  const sorted = [...days].sort((a, b) => a - b);
  const contiguous = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  if (contiguous && sorted.length > 2) return `${DAY_LABELS[sorted[0]]}-${DAY_LABELS[sorted[sorted.length - 1]]}`;
  return sorted.map((d) => DAY_LABELS[d]).join(', ');
}

export function scheduleSortKey(r: Pick<RecurringAccessRule, 'days' | 'startTime'>): string {
  return `${[...r.days].sort((a, b) => a - b)[0] ?? 9}-${r.startTime || ''}`;
}

export function recurringStatusSortKey(r: Pick<RecurringAccessRule, 'enabled' | 'activeGrantId'>): string {
  return `${r.enabled ? 'a' : 'b'}:${r.activeGrantId != null ? '0' : '1'}`;
}

export function recurringDeleteMessage(r: Pick<RecurringAccessRule, 'userLabel' | 'activeGrantId'>): string {
  return `Delete ${r.userLabel}'s recurring access? ${r.activeGrantId
    ? 'The currently active window is revoked immediately.'
    : 'Future windows will no longer be granted.'}`;
}

export function capLabel(min: number): string {
  if (!min) return 'As Requested';
  if (min % 1440 === 0) return `${min / 1440} day${min === 1440 ? '' : 's'}`;
  if (min % 60 === 0) return `${min / 60}h`;
  return `${min}m`;
}

export function hoursToMinutes(s: string): number {
  return s.trim() ? Math.max(0, Math.round(parseFloat(s) * 60)) || 0 : 0;
}

export function minutesToHours(m: number): string {
  return m ? String(m / 60) : '';
}

export function accessSummary(a?: AutoApprovalAccess | null): string {
  if (!a) return '';
  const parts: string[] = [];
  if (a.tcp) parts.push(`TCP: ${a.tcp.length ? a.tcp.join(', ') : 'all'}`);
  if (a.udp) parts.push(`UDP: ${a.udp.length ? a.udp.join(', ') : 'all'}`);
  if (a.icmp) parts.push('Ping');
  return parts.join(' · ');
}

export interface CustomAccessForm {
  tcpOn: boolean;
  tcpPorts: string[];
  udpOn: boolean;
  udpPorts: string[];
  icmpOn: boolean;
}

export function customAccessSpec(f: CustomAccessForm): AutoApprovalAccess | null {
  if (!f.tcpOn && !f.udpOn && !f.icmpOn) return null;
  return {
    ...(f.tcpOn ? { tcp: f.tcpPorts } : {}),
    ...(f.udpOn ? { udp: f.udpPorts } : {}),
    ...(f.icmpOn ? { icmp: true } : {}),
  };
}

export type ConfigEdit = number | 'new';

export function upsertAt<T>(list: T[], edit: ConfigEdit, value: T): T[] {
  return edit === 'new' ? [...list, value] : list.map((x, i) => (i === edit ? value : x));
}

export function removeAt<T>(list: T[], index: number): T[] {
  return list.filter((_, i) => i !== index);
}

export function setEnabledAt<T extends { enabled?: boolean }>(list: T[], index: number, enabled: boolean): T[] {
  return list.map((x, i) => (i === index ? { ...x, enabled } : x));
}
