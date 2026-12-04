import type { AccessRequest, AccessRequestStatus, CreateAccessRequestResult, GrantTarget, Peer, RequestTargetResult } from '@/lib/types';
import { durationPayload, type DurationState } from './duration.ts';

/** A link to Request Access with the target already chosen, so the user doesn't search for it
 *  again. The page reads ?type=&id=&name= once; the server resolves the target against its own
 *  catalogue when the request is submitted. Without a target it is the plain page. */
export function requestAccessLink(t?: GrantTarget | null): string {
  if (!t || !t.id) return '/request-access';
  const p = new URLSearchParams({ type: t.type, id: t.id, name: t.name || t.id });
  if (t.networkId) p.set('networkId', t.networkId);
  if (t.resourceType) p.set('resourceType', t.resourceType);
  if (t.access) p.set('access', JSON.stringify(t.access));
  return `/request-access?${p.toString()}`;
}

const PRESET_TARGET_TYPES: GrantTarget['type'][] = ['resource', 'network', 'profile'];

export function presetTargetFromParams(params: URLSearchParams): GrantTarget | null {
  const type = params.get('type') as GrantTarget['type'] | null;
  const id = params.get('id');
  const name = params.get('name');
  if (!type || !id || !name || !PRESET_TARGET_TYPES.includes(type)) return null;
  let access: GrantTarget['access'];
  try { access = params.get('access') ? JSON.parse(params.get('access')!) : undefined; } catch { access = undefined; }
  return {
    type, id, name,
    networkId: params.get('networkId') || undefined,
    resourceType: params.get('resourceType') || undefined,
    access,
  };
}

export function targetSignature(t: { type: string; id: string; access?: unknown }): string {
  return `${t.type}:${t.id}:${JSON.stringify(t.access ?? null)}`;
}

export function unpickedResults(results: RequestTargetResult[], chosen: GrantTarget[], types?: string[]): RequestTargetResult[] {
  const picked = new Set(chosen.map(targetSignature));
  return results
    .filter((r) => !types || types.includes(r.type))
    .filter((r) => !picked.has(targetSignature(r)));
}

export function resultToTarget(r: RequestTargetResult): GrantTarget {
  return { type: r.type, id: r.id, name: r.name, networkId: r.networkId, resourceType: r.resourceType, groupId: r.groupId, access: r.access };
}

export function proposedMinutes(d: DurationState, now: number = Date.now()): number {
  const p = durationPayload(d, now);
  if (!p) return 0;
  if (p.durationMinutes) return p.durationMinutes;
  if (p.expiresAt) return Math.max(1, Math.round((new Date(p.expiresAt).getTime() - now) / 60000));
  return 0;
}

export function submitOutcomeMessage(res: Pick<CreateAccessRequestResult, 'autoApproved' | 'pending'>): string {
  if (res.autoApproved && res.pending) return 'Part of your request was approved automatically - the rest is pending review.';
  if (res.autoApproved) return 'Approved automatically - your access has been granted.';
  return 'Request submitted - an approver will review it.';
}

export function shownTargets(r: AccessRequest): GrantTarget[] {
  return r.status === 'approved' && r.approvedTargets?.length ? r.approvedTargets : r.targets;
}

export function droppedCount(r: AccessRequest): number {
  if (r.status !== 'approved' || !r.approvedTargets?.length) return 0;
  const granted = r.approvedTargets;
  return r.targets.filter((t) => !granted.some((a) => a.type === t.type && a.id === t.id)).length;
}

export function grantedMinutes(r: AccessRequest): number | null {
  return r.status === 'approved' && r.approvedMinutes != null ? r.approvedMinutes : null;
}

export function durationLabel(r: AccessRequest): string {
  const gm = grantedMinutes(r);
  if (gm != null) return gm === 0 ? 'Unlimited' : `${gm} min`;
  return r.requestedMinutes ? `${r.requestedMinutes} min` : '-';
}

export function durationDiffers(r: AccessRequest): boolean {
  const gm = grantedMinutes(r);
  return gm != null && gm !== (r.requestedMinutes || 0);
}

export function durationSortValue(r: AccessRequest): number {
  const gm = grantedMinutes(r);
  if (gm == null) return r.requestedMinutes || 0;
  return gm === 0 ? Number.MAX_SAFE_INTEGER : gm;
}

export function requestedSortValue(r: AccessRequest): string {
  return shownTargets(r).map((t) => t.name || t.id).join(', ');
}

export const REQUEST_STATUSES: AccessRequestStatus[] = ['pending', 'approved', 'denied', 'cancelled', 'expired'];

export function requestMatches(r: AccessRequest, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    ...shownTargets(r).map((t) => t.name || t.id),
    r.reason,
    r.status,
    r.decisionNote,
  ].join(' ').toLowerCase();
  return haystack.includes(q);
}

export function peerLabel(p: Pick<Peer, 'name' | 'dns_label' | 'id'>): string {
  return p.name || p.dns_label || p.id;
}

export function ownDevices(peers: Peer[], viewerEmail: string | undefined, seesAllPeers: boolean): Peer[] {
  if (!seesAllPeers) return peers;
  const email = (viewerEmail || '').toLowerCase();
  return peers.filter((p) => (p.owner_email || '').toLowerCase() === email);
}

export const BLOCKED_RECENT_MS = 3600_000;

export function lastAttempt(p: Pick<Peer, 'last_seen' | 'last_login'>): number {
  return Math.max(new Date(p.last_seen || 0).getTime() || 0, new Date(p.last_login || 0).getTime() || 0);
}

export function splitBlockedDevices(devices: Peer[], now: number = Date.now()): { recent: Peer[]; stale: Peer[] } {
  const blocked = devices
    .filter((p) => p.approval_required && !p.force_approved)
    .sort((a, b) => lastAttempt(b) - lastAttempt(a));
  return {
    recent: blocked.filter((p) => now - lastAttempt(p) < BLOCKED_RECENT_MS),
    stale: blocked.filter((p) => now - lastAttempt(p) >= BLOCKED_RECENT_MS),
  };
}

export function hasPendingBypass(requests: AccessRequest[], peerId: string): boolean {
  return requests.some((r) => r.kind === 'bypass' && r.status === 'pending' && r.targets[0]?.id === peerId);
}
