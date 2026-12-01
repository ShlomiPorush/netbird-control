import { macMatches, macQueryKey } from '@/lib/str';
import { type Group, GroupIssued } from '@nb/interfaces/Group';
import type { Peer, PeerGroupRef, PeerKind } from '@/lib/types';

export const PEER_KINDS: PeerKind[] = ['user-device', 'server'];

export const KIND_META: Record<PeerKind, { label: string; singular: string; desc: string }> = {
  'user-device': {
    label: 'User Devices',
    singular: 'User Device',
    desc: 'Laptops, phones and other personal devices with a user behind them, typically added when the user signs in with SSO.',
  },
  server: {
    label: 'Servers',
    singular: 'Server',
    desc: 'Machines without a user behind them - servers, routers and other infrastructure peers, typically added with a setup key.',
  },
};

export function parseKind(value: string | null): PeerKind {
  return value === 'server' ? 'server' : 'user-device';
}

export const OS_OPTIONS = [
  { value: 'windows', label: 'Windows' },
  { value: 'mac', label: 'macOS' },
  { value: 'linux', label: 'Linux' },
  { value: 'android', label: 'Android' },
  { value: 'ios', label: 'iOS' },
  { value: 'other', label: 'Other' },
];

export function osKindOf(os?: string): string {
  const o = (os || '').toLowerCase();
  if (o.includes('windows')) return 'windows';
  if (o.includes('android')) return 'android';
  if (o.includes('ios') || o.includes('iphone') || o.includes('ipad')) return 'ios';
  if (o.includes('mac') || o.includes('darwin') || o.includes('os x')) return 'mac';
  if (o.includes('linux') || o.includes('debian') || o.includes('ubuntu') || o.includes('fedora') || o.includes('centos') || o.includes('redhat')) return 'linux';
  return 'other';
}

export const INACTIVE_OPTIONS = [
  { value: undefined, label: 'Any' },
  { value: 30, label: '30+ Days' },
  { value: 60, label: '60+ Days' },
  { value: 90, label: '90+ Days' },
];

export function isInactive(peer: Peer, days: number): boolean {
  if (peer.connected) return false;
  const seen = peer.last_seen ? new Date(peer.last_seen).getTime() : 0;
  return !seen || Date.now() - seen > days * 86400_000;
}

export function isNonCompliant(peer: Peer): boolean {
  return !!peer.approval_required && !peer.force_approved;
}

export function peerMatchesSearch(peer: Peer, search: string): boolean {
  const q = search.toLowerCase().trim();
  if (!q) return true;
  const macKey = macQueryKey(q);
  return (peer.name || '').toLowerCase().includes(q)
    || (peer.ip || '').toLowerCase().includes(q)
    || (peer.dns_label || '').toLowerCase().includes(q)
    || (peer.owner_email || '').toLowerCase().includes(q)
    || (peer.groups || []).some((g) => g.toLowerCase().includes(q))
    || (peer.tags || []).some((t) => t.toLowerCase().includes(q))
    || (peer.note || '').toLowerCase().includes(q)
    || (!!macKey && (peer.network_addresses || []).some((a) => macMatches(a.mac, macKey)));
}

export function groupsOf(groups: PeerGroupRef[] | undefined): Group[] {
  return (groups ?? []).map((group) => ({
    ...group,
    issued: Object.values(GroupIssued).find((issued) => issued === group.issued),
  }));
}

export function assignedGroups(groups: PeerGroupRef[] | undefined): Group[] {
  return groupsOf(groups).filter((group) => group.name !== 'All');
}

export function lastSeenSortValue(peer: Peer): number {
  if (peer.connected) return Date.now();
  const seen = peer.last_seen ? new Date(peer.last_seen).getTime() : NaN;
  return Number.isFinite(seen) ? seen : 0;
}
