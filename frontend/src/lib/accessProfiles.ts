import type { AccessProfile, AccessProfileLeftover } from '@/lib/types';

export const PROFILE_PROTOCOLS = ['all', 'tcp', 'udp', 'icmp'];

export const takesPorts = (protocol: string) => protocol === 'tcp' || protocol === 'udp';

export function protoPortsLabel(p: Pick<AccessProfile, 'protocol' | 'ports'>): string {
  return takesPorts(p.protocol) && p.ports.length ? p.ports.join(', ') : 'all';
}

export function leftoverText(items: AccessProfileLeftover[]): string {
  const names = items.map((l) => `${l.kind} ${l.name}`);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
  return `The profile was deleted. NetBird didn't confirm removing ${list}; delete ${items.length > 1 ? 'them' : 'it'} in NetBird.`;
}

export function profileMatches(p: Pick<AccessProfile, 'name'>, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || (p.name || '').toLowerCase().includes(q);
}

export function profileDeleteMessage(p: Pick<AccessProfile, 'name' | 'shared'>): string {
  return p.shared
    ? `Delete “${p.name}”? Its NetBird group and policy are removed.`
    : `Delete the Direct preset “${p.name}”? Policies already created from it are not affected.`;
}
