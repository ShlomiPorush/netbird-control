import { ucLabel } from './str.ts';

export const AUDIT_PATHS = {
  appChanges: '/events/app-changes',
  netbird: '/events/audit',
  ipHistory: '/events/ip-history',
  notifications: '/events/notifications',
} as const;

export function legacyAdminPath(tab: string | null, inTenant: boolean): string {
  if (tab === 'netbird') return AUDIT_PATHS.netbird;
  if (tab === 'ips') return AUDIT_PATHS.ipHistory;
  if (tab === 'outbound' && !inTenant) return AUDIT_PATHS.notifications;
  return AUDIT_PATHS.appChanges;
}

export interface Choice {
  value: string;
  label: string;
}

export const APP_CATEGORIES: Choice[] = [
  { value: '', label: 'All Categories' },
  { value: 'resources', label: 'Resources & Routing' },
  { value: 'networks', label: 'Networks' },
  { value: 'policies', label: 'Policies' },
  { value: 'inventory', label: 'Peers & Groups' },
  { value: 'automation', label: 'Automation' },
  { value: 'requests', label: 'Access Requests' },
  { value: 'settings', label: 'Settings, Filters & Access' },
];

export const NB_CATEGORIES: Choice[] = [
  { value: '', label: 'All Categories' },
  { value: 'nb_peers', label: 'Peers' },
  { value: 'nb_users', label: 'Users & Access' },
  { value: 'nb_groups', label: 'Groups' },
  { value: 'nb_policies', label: 'Policies & Posture' },
  { value: 'nb_keys', label: 'Setup Keys' },
  { value: 'nb_network', label: 'Network & DNS' },
  { value: 'nb_other', label: 'Other' },
];

export const OUTBOUND_CHANNELS: Choice[] = [
  { value: '', label: 'All Channels' },
  { value: 'email', label: 'Email' },
  { value: 'telegram', label: 'Telegram' },
];

export const OUTBOUND_STATUSES: Choice[] = [
  { value: '', label: 'All Statuses' },
  { value: 'sent', label: 'Sent' },
  { value: 'failed', label: 'Failed' },
];

export const NEWEST_FIRST = '';

const pair = (key: string, label: string, asc: string, desc: string): Choice[] => [
  { value: `${key}:asc`, label: `${label} ${asc}` },
  { value: `${key}:desc`, label: `${label} ${desc}` },
];

export const APP_CHANGES_SORTS: Choice[] = [
  { value: NEWEST_FIRST, label: 'Newest First' },
  { value: 'time:asc', label: 'Oldest First' },
  ...pair('user', 'User', 'A-Z', 'Z-A'),
  ...pair('action', 'Action', 'A-Z', 'Z-A'),
  ...pair('target', 'Target', 'A-Z', 'Z-A'),
];

export const NETBIRD_EVENT_SORTS: Choice[] = [
  { value: NEWEST_FIRST, label: 'Newest First' },
  { value: 'event:asc', label: 'Oldest First' },
  ...pair('user', 'Initiator ID', 'A-Z', 'Z-A'),
];

export function sortChoiceParams(choice: string): { sort?: string; dir?: string } {
  const [sort, dir] = choice.split(':');
  return sort && (dir === 'asc' || dir === 'desc') ? { sort, dir } : {};
}

export interface ColumnSort {
  id: string;
  desc: boolean;
}

export function columnSortParams(sorting: ColumnSort[], allowed: readonly string[]): { sort?: string; dir?: string } {
  const s = sorting[0];
  if (!s || !allowed.includes(s.id)) return {};
  return { sort: s.id, dir: s.desc ? 'desc' : 'asc' };
}

export const IP_HISTORY_SORT_KEYS = ['ip', 'external', 'user', 'device', 'firstSeen', 'lastSeen', 'status'] as const;
export const OUTBOUND_SORT_KEYS = ['time', 'channel', 'recipient', 'feature', 'subject'] as const;

export function featureLabel(feature: string): string {
  return feature ? ucLabel(feature.replace(/^nb_/, 'NetBird ').replace(/[-_]/g, ' ')) : '';
}

export function rangeParams(range: { from?: Date; to?: Date } | undefined): { from?: string; to?: string } {
  return {
    from: range?.from ? range.from.toISOString() : undefined,
    to: range?.to ? range.to.toISOString() : undefined,
  };
}
