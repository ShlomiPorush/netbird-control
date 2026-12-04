import type { CleanupCategory, CleanupReport } from './types';

export interface Finding {
  key: string;
  category: CleanupCategory;
  id: string;
  name: string;
  detail: string;
  link?: string;
  weight: number;
}

export const CATEGORY_META: Record<CleanupCategory, { label: string; variant: 'red' | 'yellow' | 'blue' | 'gray'; explain: string }> = {
  'orphaned-policy': { label: 'Orphaned Policy', variant: 'red', explain: 'References a group or resource that no longer exists' },
  'ineffective-policy': { label: 'Ineffective Policy', variant: 'yellow', explain: 'Enabled but grants nothing' },
  'empty-group': { label: 'Unused Group', variant: 'gray', explain: 'No members and not referenced anywhere' },
  'unreachable-resource': { label: 'Unreachable Resource', variant: 'blue', explain: 'No enabled policy points at it' },
  'stale-peer': { label: 'Stale Device', variant: 'yellow', explain: 'Offline for a long time' },
};

export const CATEGORIES: CleanupCategory[] = ['orphaned-policy', 'ineffective-policy', 'empty-group', 'unreachable-resource', 'stale-peer'];

export const CATEGORY_OPTIONS = [
  { value: '', label: 'All Categories' },
  { value: 'orphaned-policy', label: 'Orphaned Policies' },
  { value: 'ineffective-policy', label: 'Ineffective Policies' },
  { value: 'empty-group', label: 'Unused Groups' },
  { value: 'unreachable-resource', label: 'Unreachable Resources' },
  { value: 'stale-peer', label: 'Stale Devices' },
];

export const STALE_OPTIONS = [30, 60, 90, 180].map((d) => ({ value: String(d), label: `Not Seen ${d}+ Days` }));

export function buildFinding(category: CleanupCategory, item: Record<string, unknown>, formatTime: (iso: string) => string): Finding {
  const s = (k: string) => String(item[k] ?? '');
  switch (category) {
    case 'orphaned-policy': {
      const missing = (item.missing as { kind: string }[]) || [];
      const kinds = [...new Set(missing.map((m) => m.kind))].join(' and ');
      return {
        key: `op:${s('id')}`, category, id: s('id'), name: s('name'),
        detail: `References ${missing.length === 1 ? 'a deleted' : `${missing.length} deleted`} ${kinds}${missing.length === 1 ? '' : 's'}${item.enabled ? '' : ' - policy is disabled'}`,
        link: '/policies', weight: 0,
      };
    }
    case 'ineffective-policy':
      return { key: `ip:${s('id')}`, category, id: s('id'), name: s('name'), detail: `Grants nothing: ${s('reason')}`, link: '/policies', weight: 0 };
    case 'empty-group':
      return {
        key: `g:${s('id')}`, category, id: s('id'), name: s('name'),
        detail: `No members, no resources, not referenced by any policy, route, DNS or setup key${s('issued') === 'integration' ? ' - synced from your identity provider, delete it there' : ''}`,
        link: `/groups/${encodeURIComponent(s('id'))}`, weight: 0,
      };
    case 'unreachable-resource':
      return {
        key: `r:${s('id')}`, category, id: s('id'), name: s('name'),
        detail: `${s('address')}${s('network') ? ` · ${s('network')}` : ''} - no enabled policy points at it, so nobody can reach it`,
        link: s('networkId') ? `/networks/${encodeURIComponent(s('networkId'))}?resource=${encodeURIComponent(s('id'))}` : undefined, weight: 0,
      };
    case 'stale-peer':
      return {
        key: `pe:${s('id')}`, category, id: s('id'), name: s('name'),
        detail: `Last seen ${item.days} days ago (${formatTime(s('lastSeen'))})${s('owner') ? ` · ${s('owner')}` : ''}${s('kind') === 'server' ? ' · server' : ''}`,
        link: `/peers/${encodeURIComponent(s('id'))}`, weight: Number(item.days) || 0,
      };
  }
}

export function reportFindings(data: CleanupReport, formatTime: (iso: string) => string): Finding[] {
  const rows = (category: CleanupCategory, items: object[]) =>
    items.map((x) => buildFinding(category, x as Record<string, unknown>, formatTime));
  return [
    ...rows('orphaned-policy', data.orphanedPolicies),
    ...rows('ineffective-policy', data.ineffectivePolicies),
    ...rows('empty-group', data.emptyGroups),
    ...rows('unreachable-resource', data.unreachableResources),
    ...rows('stale-peer', data.stalePeers),
  ];
}

export function ignoredFindings(data: CleanupReport, formatTime: (iso: string) => string): Finding[] {
  return (data.ignored || []).map((x) => buildFinding(x.category, x as unknown as Record<string, unknown>, formatTime));
}

export function categoryCounts(findings: Finding[]): Record<string, number> {
  const m: Record<string, number> = {};
  for (const f of findings) m[f.category] = (m[f.category] || 0) + 1;
  return m;
}

export function findingMatches(f: Finding, q: string): boolean {
  const query = q.trim().toLowerCase();
  return !query || f.name.toLowerCase().includes(query) || f.detail.toLowerCase().includes(query);
}

export function compareDetail(a: Finding, b: Finding): number {
  if (a.weight && b.weight) return b.weight - a.weight;
  if (a.weight || b.weight) return a.weight ? -1 : 1;
  const x = a.detail.toLowerCase();
  const y = b.detail.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}

export function isUnlisted(category: CleanupCategory, proxyUnread: boolean): boolean {
  return proxyUnread && (category === 'empty-group' || category === 'unreachable-resource');
}
