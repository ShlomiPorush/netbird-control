import type { DeviceDiagnosis, DiagCheck, DiagnosticsInfo, GrantTarget, Peer, TargetDiagnosis } from './types';
import { requestAccessLink } from './requestAccess.ts';

export type DiagHosts = DiagnosticsInfo['hosts'];

export const DEFAULT_HOSTS: DiagHosts = { management: 'api.netbird.io', signal: 'signal.netbird.io', stun: 'stun.netbird.io' };

export const NETBIRD_STUN_PORTS = [3478, 5555, 443, 80];

export interface HttpsResult { ok: boolean; ms?: number }
export interface StunResult { ok: boolean; publicIp?: string; ms?: number; gathered: boolean }
export interface StunAttempt extends StunResult { port: number }

export function diagKey(peerId: string, address: string): string {
  return `${peerId}|${address.trim().toLowerCase()}`;
}

export function addressWithoutPort(address: string): string {
  const a = address.trim();
  const i = a.lastIndexOf(':');
  return i > 0 && /^\d{1,5}$/.test(a.slice(i + 1)) ? a.slice(0, i) : a;
}

export function isWindowsOs(os?: string): boolean {
  return /windows/i.test(os || '');
}

type PickerPeer = Pick<Peer, 'id' | 'name' | 'connected' | 'kind' | 'ip' | 'owner_name' | 'owner_email' | 'user_id'>;

export interface DeviceOption { value: string; label: string; subtitle?: string; group?: string }

export const NO_DEVICE_OPTION: DeviceOption = { value: '', label: 'Select a device…' };

function isViewersPeer(p: PickerPeer, email: string, uid: string): boolean {
  return !!(
    (uid && (p.user_id === uid || String(p.user_id || '').endsWith(`|${uid}`)))
    || (email && (p.owner_email || '').toLowerCase() === email)
  );
}

function deviceOption(p: PickerPeer, group?: string): DeviceOption {
  return {
    value: p.id,
    label: `${p.name}${p.connected ? '' : ' (offline)'}`,
    subtitle: p.kind === 'server'
      ? `Server${p.ip ? ` · ${p.ip}` : ''}`
      : `${p.owner_name || p.owner_email || 'No owner'}${p.ip ? ` · ${p.ip}` : ''}`,
    ...(group ? { group } : {}),
  };
}

export function deviceOptions(peers: PickerPeer[], viewer: { email?: string | null; user_id?: string | null } | null | undefined): DeviceOption[] {
  const email = (viewer?.email || '').toLowerCase();
  const uid = viewer?.user_id || '';
  const byName = (a: PickerPeer, b: PickerPeer) => (a.name || '').localeCompare(b.name || '');
  const mine = peers.filter((p) => isViewersPeer(p, email, uid)).sort(byName);
  const others = peers.filter((p) => !isViewersPeer(p, email, uid)).sort(byName);
  const grouped = mine.length > 0 && others.length > 0;
  return [
    NO_DEVICE_OPTION,
    ...mine.map((p) => deviceOption(p, grouped ? 'My Devices' : undefined)),
    ...others.map((p) => deviceOption(p, grouped ? 'All Other Devices' : undefined)),
  ];
}

export function preselectedPeer(fromUrl: string | null, peers: { id: string }[], matches: { id: string }[] | undefined): string | null {
  if (fromUrl && peers.some((p) => p.id === fromUrl)) return fromUrl;
  if (matches?.length === 1) return matches[0].id;
  if (peers.length === 1) return peers[0].id;
  return null;
}

export function matchSummary(info: Pick<DiagnosticsInfo, 'ip' | 'matches'> | undefined) {
  if (!info || info.matches.length === 0) return null;
  return { ip: info.ip, shown: info.matches.slice(0, 2), more: Math.max(0, info.matches.length - 2) };
}

export interface Step { key: string; label: string; done: boolean }

export function runSteps(peerName: string, hosts: DiagHosts, targetLabel: string): Step[] {
  return [
    { key: 'device', label: `Device state - ${peerName} (server view)` },
    { key: 'mgmt', label: `Management server - ${hosts.management}` },
    { key: 'signal', label: `Signal server - ${hosts.signal}` },
    { key: 'stun', label: 'STUN / UDP (WebRTC, this browser)' },
    ...(targetLabel ? [{ key: 'tgt', label: `Access path - ${targetLabel}` }] : []),
  ].map((d) => ({ ...d, done: false }));
}

export function markStepDone(steps: Step[], key: string): Step[] {
  return steps.map((s) => (s.key === key ? { ...s, done: true } : s));
}

export function progressPercent(steps: Step[]): number {
  if (!steps.length) return 6;
  return Math.max(6, (steps.filter((s) => s.done).length / steps.length) * 100);
}

export function stepText(s: Step): string {
  return s.done ? s.label : `Checking ${s.label}…`;
}

export function stunCheck(attempts: StunAttempt[], reference: StunResult, stunHost: string): DiagCheck {
  const hit = attempts.find((r) => r.ok);
  if (hit) {
    return {
      key: 'b-stun', label: 'STUN (UDP)', status: 'PASS',
      detail: `Binding response on UDP ${hit.port} (${hit.ms} ms)${hit.publicIp ? ` - public IP ${hit.publicIp}` : ''}${hit.port !== 3478 ? '. Port 3478 did not answer - fine, NetBird also uses 80/443/5555' : ''}`,
    };
  }
  if (reference.ok) {
    return { key: 'b-stun', label: 'STUN (UDP)', status: 'WARN', detail: `${stunHost} did not answer on any port (80/443/3478/5555), but a reference STUN server (Google) did - UDP works here, so a firewall rule is likely blocking NetBird's STUN specifically` };
  }
  if (attempts.some((r) => r.gathered) || reference.gathered) {
    return { key: 'b-stun', label: 'STUN (UDP)', status: 'WARN', detail: 'No response from ANY STUN server - outbound UDP appears blocked on this network; direct (P2P) connections may fail and traffic will fall back to relay (slower, but works)' };
  }
  return { key: 'b-stun', label: 'STUN (UDP)', status: 'WARN', detail: 'WebRTC produced no candidates at all - a browser extension, privacy setting or policy is blocking WebRTC (common with ad/privacy blockers). Try another browser or a private window, or run the downloadable script for a network-level UDP test' };
}

export function browserChecks(hosts: DiagHosts, mgmt: HttpsResult, signal: HttpsResult, stun: DiagCheck): DiagCheck[] {
  return [
    mgmt.ok
      ? { key: 'b-mgmt', label: 'Management Server', status: 'PASS', detail: `Reached ${hosts.management} over HTTPS (${mgmt.ms} ms) from this browser` }
      : { key: 'b-mgmt', label: 'Management Server', status: 'FAIL', detail: `Could not reach ${hosts.management}:443 from this network - a firewall or proxy here is blocking it` },
    signal.ok
      ? { key: 'b-signal', label: 'Signal Server', status: 'PASS', detail: `Reached ${hosts.signal} over HTTPS (${signal.ms} ms) from this browser` }
      : { key: 'b-signal', label: 'Signal Server', status: 'FAIL', detail: `Could not reach ${hosts.signal}:443 from this network - a firewall or proxy here is blocking it` },
    stun,
  ];
}

export function allChecks(device: DeviceDiagnosis | null, browser: DiagCheck[] | null, target: TargetDiagnosis | null): DiagCheck[] {
  return [...(device?.checks || []), ...(browser || []), ...(target?.findings || [])];
}

export function problemRows(checks: DiagCheck[]): DiagCheck[] {
  return [...checks.filter((c) => c.status === 'FAIL'), ...checks.filter((c) => c.status === 'WARN')].slice(0, 6);
}

export function requestLinkFor(target: GrantTarget | null, diag: TargetDiagnosis | null): string {
  const resolved = diag?.target && diag.target.id
    ? {
      type: diag.target.type as GrantTarget['type'], id: diag.target.id, name: diag.target.name,
      networkId: diag.target.networkId, resourceType: diag.target.resourceType, access: undefined,
    }
    : target;
  return requestAccessLink(resolved);
}

export type VerdictTone = 'ok' | 'warn' | 'bad';

export interface Verdict {
  tone: VerdictTone;
  headline: string;
  todo: string;
  button?: { label: string; to: string };
  coverage?: boolean;
}

export function verdictFor({ checks, loginExpired, requestLink, canAddResource }: {
  checks: DiagCheck[];
  loginExpired: boolean;
  requestLink: string;
  canAddResource: boolean;
}): Verdict {
  const fail = (key: string) => checks.some((c) => c.key === key && c.status === 'FAIL');
  if (fail('compliance')) return {
    tone: 'bad', headline: 'Your device is blocked by the organization\'s security checks.',
    todo: 'It has no network access right now - nothing you reach through NetBird will work until it passes the checks or an admin approves a bypass.',
    button: { label: 'Request a Bypass', to: '/request-access' },
  };
  if (fail('connection')) return loginExpired
    ? {
      tone: 'bad', headline: 'Your device is signed out of NetBird.',
      todo: 'Open the NetBird app on the device and sign in again (or run: netbird up). Everything should come back once you are signed in.',
    }
    : {
      tone: 'bad', headline: 'Your device is not connected to NetBird.',
      todo: 'Make sure the NetBird app is running and connected on the device. If it looks connected and this persists, run the downloadable script on it.',
    };
  if (fail('target')) return {
    tone: 'bad', headline: 'The target you checked is disabled or no longer exists.',
    todo: 'An admin disabled or removed it. If you still need it, contact your admin.',
  };
  if (fail('coverage')) return {
    tone: 'bad', headline: 'This address is not part of the NetBird network.', coverage: true,
    todo: canAddResource
      ? 'NetBird is not involved when you connect to it. If it should be reachable through NetBird, you can add it as a resource below.'
      : 'NetBird is not involved when you connect to it, so whatever fails there is not a NetBird problem. If it SHOULD be reachable through NetBird, ask your admin to add it as a resource.',
  };
  if (fail('routers')) return {
    tone: 'bad', headline: 'The problem is on the server side - not your device.',
    todo: 'No routing peer is online in the target\'s network, so it is unreachable for EVERYONE right now. Contact your admin.',
  };
  if (fail('policy')) return {
    tone: 'bad', headline: 'You do not have permission to reach this target.',
    todo: 'Your device and connection are fine - there is simply no access rule that includes you. Request access and an approver will review it.',
    button: { label: 'Request Access', to: requestLink },
  };
  if (fail('port')) return {
    tone: 'bad', headline: 'You have access to this target - but not on this port.',
    todo: 'Request access for the specific port you need and an approver will review it.',
    button: { label: 'Request Access', to: requestLink },
  };
  if (fail('route')) return {
    tone: 'bad', headline: 'Your device does not receive this route.',
    todo: 'The address is routed through NetBird, but your device is not in the group that gets the route. Ask your admin to add it.',
  };
  if (checks.some((c) => (c.key === 'b-mgmt' || c.key === 'b-signal') && c.status === 'FAIL')) return {
    tone: 'bad', headline: 'The network you are browsing from is blocking NetBird.',
    todo: 'This is about your current location (a firewall or proxy there), not your device or your account. Try a different network or contact your IT.',
  };
  const exit = checks.find((c) => c.key === 'exitnode');
  if (exit) return {
    tone: 'ok', headline: 'This address is not routed through NetBird.',
    todo: `Traffic to it takes the regular internet path, so a problem reaching it is not a NetBird problem. (Side note: an Exit Node is offered to this device - turning it on from the NetBird tray menu would send ALL internet traffic, including this address, through NetBird. ${exit.detail}.)`,
  };
  const warn = checks.find((c) => c.status === 'WARN');
  if (warn) return {
    tone: 'warn', headline: 'Everything works - with a small caveat.',
    todo: warn.detail,
  };
  return {
    tone: 'ok', headline: 'Everything looks good.',
    todo: 'All checks passed. If something still does not work, run the downloadable script on the device itself - it checks what a browser cannot.',
  };
}
