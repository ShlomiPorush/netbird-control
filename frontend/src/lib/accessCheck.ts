import type { AccessCheckParams } from '@/lib/queries';
import type {
  AccessAuthorization, AccessDeviceBlocker, AccessPortsDesc, AccessQuery, AccessTargetInfo, AccessVerdict, UserAccessResult,
  WhoAuthorizedUser,
} from '@/lib/types';

export type CheckMode = 'user' | 'who';
export type Tone = 'green' | 'amber' | 'red' | 'gray';

export const VERDICT: Record<AccessVerdict | 'cannot_connect', { label: string; tone: Tone }> = {
  granted: { label: 'Has Access', tone: 'green' },
  partial: { label: 'Partial Access', tone: 'amber' },
  conditional: { label: 'Depends On Posture Checks', tone: 'amber' },
  port_blocked: { label: 'Not On This Port', tone: 'amber' },
  cannot_determine: { label: 'Cannot Determine', tone: 'gray' },
  pending: { label: 'Pending Device', tone: 'gray' },
  denied: { label: 'No Access', tone: 'red' },
  cannot_connect: { label: 'Cannot Connect', tone: 'red' },
};

const VERDICT_ORDER: AccessVerdict[] = ['granted', 'partial', 'conditional', 'port_blocked', 'cannot_determine', 'pending', 'denied'];

export function verdictRank(v: AccessVerdict): number {
  return VERDICT_ORDER.indexOf(v);
}

export const BLOCKER: Record<AccessDeviceBlocker, string> = {
  user_blocked: 'The user is blocked',
  login_expired: 'The sign-in expired - the device must sign in again',
  compliance: 'Blocked by compliance checks (no bypass)',
  compliance_unknown: 'Waiting for compliance approval - the bypass status could not be read',
};

export const PART_REASON: Record<string, string> = {
  no_route: 'No route - no policy reaches this part for this device',
  ambiguous_route: 'Two resources have exactly this address - NetBird may pick either one',
  unparsable_rule: 'A blocking rule has a port format this check does not understand',
  not_checked: 'No policy targets this resource directly, and overlap is not checked for this address type',
  router_unknown: 'The routing peers of a network that covers this part could not be read, or it is not certain they can route (compliance or sign-in state), so the rules that apply here are not known',
  router_differs: 'This network has several routing peers, and they apply different rules here - the answer depends on which one carries the traffic',
};

const AUTH_LABEL: Record<AccessVerdict, string> = {
  granted: 'Authorized',
  partial: 'Partly Authorized',
  conditional: 'Authorized If Posture Checks Pass',
  port_blocked: 'Not Authorized On This Port',
  cannot_determine: 'Cannot Determine',
  pending: 'Not Authorized',
  denied: 'Not Authorized',
};

export function authLabel(v: AccessVerdict, q?: AccessQuery): string {
  if (v === 'port_blocked' && q && !q.port) return 'Not Authorized For This Protocol';
  return AUTH_LABEL[v];
}

export function verdictLabel(v: AccessVerdict | 'cannot_connect', q?: AccessQuery): string {
  if (v === 'port_blocked' && q && !q.port) return 'Not For This Protocol';
  return VERDICT[v].label;
}

export const authorizedVerdict = (v: AccessVerdict) => v === 'granted' || v === 'partial' || v === 'conditional';

export const queryText = (q: AccessQuery) => (q.protocol === 'any' ? 'any traffic' : `${q.protocol.toUpperCase()}${q.port ? ` port ${q.port}` : ''}`);

export function portsText(p?: AccessPortsDesc): string {
  if (!p) return '';
  if (p.tcp === 'all' && p.udp === 'all' && p.icmp) return 'All traffic';
  const out: string[] = [];
  if (p.tcp) out.push(`TCP ${p.tcp}`);
  if (p.udp) out.push(`UDP ${p.udp}`);
  if (p.icmp) out.push('ICMP');
  return out.join(' · ') || 'Nothing';
}

export function targetName(t: AccessTargetInfo): string {
  return t.type === 'network' ? `network ${t.name}` : `${t.name}${t.address && t.address !== t.name ? ` (${t.address})` : ''}`;
}

export function toParams(target: string, protocol: string, port: string): AccessCheckParams | null {
  const i = target.indexOf(':');
  if (i < 1) return null;
  const type = target.slice(0, i);
  if (type !== 'resource' && type !== 'network') return null;
  const proto = ['tcp', 'udp', 'icmp'].includes(protocol) ? protocol : 'any';
  return { type, id: target.slice(i + 1), protocol: proto, port: proto === 'tcp' || proto === 'udp' ? port : '' };
}

export interface CheckFields { user: string; target: string; protocol: string; port: string }

export const portTakesNumber = (protocol: string) => protocol === 'tcp' || protocol === 'udp';

export function isValidPort(port: string): boolean {
  return !port || (/^\d{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535);
}

export function committedFields(draft: CheckFields): CheckFields {
  return {
    user: draft.user,
    target: draft.target,
    protocol: draft.protocol === 'any' ? '' : draft.protocol,
    port: portTakesNumber(draft.protocol) ? draft.port : '',
  };
}

export function sameCheck(next: CheckFields, current: CheckFields, mode: CheckMode): boolean {
  return next.target === current.target
    && (next.protocol || 'any') === current.protocol
    && next.port === current.port
    && (mode === 'who' || next.user === current.user);
}

export function authExplanation(a: AccessAuthorization, q: AccessQuery): string {
  if (a.reason === 'user_blocked') return 'The user is blocked in NetBird.';
  switch (a.verdict) {
    case 'granted': return q.protocol === 'any' ? 'A policy from the user\'s groups allows access to it.' : `A policy from the user's groups allows ${queryText(q)}.`;
    case 'partial': return 'The user is authorized for some of the resources in this network (some may need posture checks).';
    case 'conditional': return 'A policy allows it only for a device that passes its posture checks.';
    case 'port_blocked': return `A policy from the user's groups reaches it, but not for ${queryText(q)}.`;
    default: {
      const blocked = [...new Set(a.resources.filter((x) => x.reason === 'blocked_by_policy').flatMap((x) => x.blockedBy))];
      return blocked.length ? `A blocking rule covers it: ${blocked.join(', ')}.` : 'No policy from the user\'s groups reaches it.';
    }
  }
}

export function deviceGap(r: UserAccessResult): string | null {
  if (!authorizedVerdict(r.authorization.verdict) || authorizedVerdict(r.verdict)) return null;
  if (r.reason === 'no_devices') return 'The user has no devices yet.';
  if (r.reason === 'device_cannot_connect') return 'A device of the user cannot connect right now - see Device Details.';
  if (r.verdict === 'cannot_determine') return 'Whether the user\'s devices can reach it right now cannot be determined - see Device Details.';
  return 'None of the user\'s devices has this access right now - see Device Details for why.';
}

export function userExplanation(r: UserAccessResult): string {
  if (r.reason === 'user_blocked') return 'The user is blocked in NetBird, so none of their devices can connect.';
  if (r.reason === 'device_cannot_connect') return 'A device matches a policy, but it cannot connect right now. The reason is shown on the device.';
  const q = queryText(r.query);
  const byVerdict: Record<AccessVerdict, string> = {
    granted: `At least one of ${r.user.name}'s devices can reach it (${q}).`,
    partial: `A device can reach only part of it (${q}). The breakdown below shows which part.`,
    conditional: 'Access depends on posture checks that run on the device. Both outcomes are shown below.',
    port_blocked: `A device can reach it, but not for ${q}. The open ports are shown below.`,
    cannot_determine: 'NetBird\'s configuration does not give one clear answer. The reasons are shown below.',
    pending: `${r.user.name}'s groups would give a device access, but none of their devices is in those groups yet.`,
    denied: 'No policy lets any of this user\'s devices reach it.',
  };
  return r.reason === 'no_devices' ? `${byVerdict[r.verdict]} The user has no devices.` : byVerdict[r.verdict];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface WhoSummary { tone: Tone; title: string; lines: string[] }

export function whoSummary(authorized: WhoAuthorizedUser[], q: AccessQuery): WhoSummary {
  const count = (v: AccessVerdict) => authorized.filter((u) => u.verdict === v).length;
  const full = count('granted');
  const any = full + count('partial');
  const conditional = count('conditional');
  const uncertain = count('cannot_determine');
  const portOnly = count('port_blocked');
  const tone: Tone = full ? 'green' : any || conditional ? 'amber' : uncertain ? 'gray' : 'red';
  const title = any ? `${plural(any, 'User', 'Users')} Authorized`
    : conditional ? `${plural(conditional, 'User', 'Users')} Authorized If Posture Checks Pass` : 'No User Authorized';
  const lines: string[] = [];
  if (any > full) lines.push(`${plural(any - full, 'of them is', 'of them are')} authorized for only part of it.`);
  if (any > 0 && conditional > 0) lines.push(`${plural(conditional, 'more is', 'more are')} authorized only for a device that passes posture checks.`);
  if (uncertain > 0) lines.push(`For ${plural(uncertain, 'more user', 'more users')} the answer cannot be determined.`);
  if (portOnly > 0) lines.push(`${plural(portOnly, 'more is', 'more are')} authorized for it, but not for ${queryText(q)}.`);
  return { tone, title, lines };
}

export function whoUserMatches(u: WhoAuthorizedUser, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [u.user.name, u.user.email, ...u.resources.flatMap((x) => [x.resource.name, ...x.policies])]
    .some((v) => (v || '').toLowerCase().includes(q));
}
