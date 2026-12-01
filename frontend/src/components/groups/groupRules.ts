import type { NbGroup } from '@/lib/types';

export type GroupCounts = Pick<NbGroup,
  'users_count' | 'peers_count' | 'policies_count' | 'resources_count' | 'routes_count' | 'nameservers_count' | 'zones_count' | 'setup_keys_count'>;

export type GroupTab = 'users' | 'peers' | 'policies' | 'resources' | 'routes' | 'nameservers' | 'zones' | 'setup-keys';

export const GROUP_TABS: { key: GroupTab; countKey: keyof GroupCounts; label: string; usedIn: string }[] = [
  { key: 'users', countKey: 'users_count', label: 'Users', usedIn: 'User(s)' },
  { key: 'peers', countKey: 'peers_count', label: 'Peers', usedIn: 'Peer(s)' },
  { key: 'policies', countKey: 'policies_count', label: 'Policies', usedIn: 'Policies' },
  { key: 'resources', countKey: 'resources_count', label: 'Resources', usedIn: 'Network Resource(s)' },
  { key: 'routes', countKey: 'routes_count', label: 'Network Routes', usedIn: 'Network Route(s)' },
  { key: 'nameservers', countKey: 'nameservers_count', label: 'Nameservers', usedIn: 'Nameserver(s)' },
  { key: 'zones', countKey: 'zones_count', label: 'Zones', usedIn: 'Zone(s)' },
  { key: 'setup-keys', countKey: 'setup_keys_count', label: 'Setup Keys', usedIn: 'Setup Key(s)' },
];

const REFERENCE_KEYS: (keyof GroupCounts)[] = ['policies_count', 'resources_count', 'routes_count', 'nameservers_count', 'zones_count', 'setup_keys_count'];

export function isAllGroup(group: { name: string }) {
  return group.name === 'All';
}

export function groupInUse(group: GroupCounts) {
  return GROUP_TABS.some((t) => (group[t.countKey] || 0) > 0);
}

export function groupReferenceCount(group: GroupCounts) {
  return REFERENCE_KEYS.reduce((n, k) => n + (group[k] || 0), 0);
}

export function groupDeleteBlockedReason(group: GroupCounts & { name: string }) {
  if (isAllGroup(group)) return 'The “All” group can’t be deleted.';
  const refs = groupReferenceCount(group);
  if (refs > 0) return `In use by ${refs} policy / route / DNS reference${refs === 1 ? '' : 's'}. Remove those first.`;
  return undefined;
}

export function groupDeletable(group: GroupCounts & { name: string }) {
  return !groupDeleteBlockedReason(group);
}

export function groupDeleteMessage(group: GroupCounts & { name: string }) {
  const members = group.peers_count || group.users_count
    ? ` It will be unassigned from ${group.peers_count} peer(s) and ${group.users_count} user(s).`
    : '';
  return `"${group.name}" will be permanently removed from NetBird.${members} This can't be undone.`;
}

export function defaultGroupTab(group: { name: string }): GroupTab {
  return isAllGroup(group) ? 'policies' : 'users';
}

export function groupTabHref(id: string, tab: GroupTab) {
  return `/groups/${encodeURIComponent(id)}?tab=${tab}`;
}

