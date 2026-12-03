import { ACTIVITY_CODES } from '../netbird-dashboard/codes/activityCodes.ts';
import type { ActivityEvent } from '../netbird-dashboard/interfaces/ActivityEvent.ts';
import type { AdminEvent, UserRef } from './types.ts';
import { formatUserId } from './logfmt.ts';

export type MetaType = 'string' | 'number' | 'boolean';
type Keys = Readonly<Record<string, MetaType>>;

export interface SentenceKeys {
  required?: Keys;
  anyOf?: readonly Keys[];
  optional?: Keys;
}

const s = (...keys: string[]): Keys => Object.fromEntries(keys.map((k) => [k, 'string' as const]));
const LOCATION = s('location_connection_ip', 'location_country_code', 'location_city_name');
const req = (...keys: string[]): SentenceKeys => ({ required: s(...keys) });
const NONE: SentenceKeys = {};
const PEER_WITH_LOCATION: SentenceKeys = { required: s('name', 'ip'), optional: LOCATION };
const USER = req('username', 'email');
const ROUTE: SentenceKeys = { required: s('name'), anyOf: [s('domains'), s('network_range')] };
const PLATFORM_OPTIONAL: SentenceKeys = { optional: s('platform') };
const MSP = req('msp_name', 'msp_domain');

export const SENTENCE_KEYS: Readonly<Record<string, SentenceKeys>> = {
  'setupkey.revoke': req('name', 'key'),
  'setupkey.delete': req('name', 'key'),
  'setupkey.add': req('name', 'key'),
  'peer.setupkey.add': { required: s('name', 'ip', 'setup_key_name'), optional: LOCATION },
  'setupkey.group.delete': req('group', 'setupkey'),
  'setupkey.group.add': req('group', 'setupkey'),
  'dashboard.login': req('username'),
  'policy.update': req('name'),
  'policy.delete': req('name'),
  'policy.add': req('name'),
  'route.delete': ROUTE,
  'route.update': ROUTE,
  'route.add': ROUTE,
  'user.peer.delete': PEER_WITH_LOCATION,
  'user.peer.add': PEER_WITH_LOCATION,
  'user.peer.update': PEER_WITH_LOCATION,
  'user.join': req('username'),
  'user.invite': USER,
  'user.create': USER,
  'user.group.add': req('group', 'username'),
  'user.block': USER,
  'user.unblock': USER,
  'user.delete': USER,
  'user.group.delete': req('group', 'username', 'email'),
  'user.role.update': req('role', 'username', 'email'),
  'user.approve': USER,
  'user.reject': USER,
  'user.password.change': USER,
  'user.invite.link.create': USER,
  'user.invite.link.accept': USER,
  'user.invite.link.regenerate': USER,
  'user.invite.link.delete': USER,
  'service.user.create': req('name'),
  'service.user.delete': req('name'),
  'peer.group.delete': req('group', 'peer_ip'),
  'peer.group.add': req('group', 'peer_ip'),
  'peer.login.expire': { required: s('name'), optional: s('reason') },
  'peer.ssh.disable': req('name'),
  'peer.ssh.enable': req('name'),
  'peer.login.expiration.disable': req('name'),
  'peer.login.expiration.enable': req('name'),
  'peer.rename': req('ip', 'name'),
  'peer.approve': req('ip'),
  'peer.ip.update': req('name', 'old_ip', 'ip'),
  'peer.user.add': PEER_WITH_LOCATION,
  'group.add': req('name'),
  'group.delete': req('name'),
  'group.update': req('old_name', 'new_name'),
  'account.create': req('initiator_name'),
  'account.setting.peer.login.expiration.update': NONE,
  'account.setting.peer.login.expiration.enable': NONE,
  'account.setting.peer.login.expiration.disable': NONE,
  'account.network.range.update': req('old_network_range', 'new_network_range'),
  'nameserver.group.add': req('name'),
  'nameserver.group.delete': req('name'),
  'nameserver.group.update': req('name'),
  'personal.access.token.create': req('name', 'username'),
  'personal.access.token.delete': req('name', 'username'),
  'integration.create': PLATFORM_OPTIONAL,
  'integration.delete': PLATFORM_OPTIONAL,
  'integration.update': PLATFORM_OPTIONAL,
  'integration.enable': PLATFORM_OPTIONAL,
  'integration.disable': PLATFORM_OPTIONAL,
  'integration.disable-by-system': { optional: s('platform', 'reason') },
  'dns.setting.disabled.management.group.add': req('group'),
  'dns.setting.disabled.management.group.delete': req('group'),
  'posture.check.updated': req('name'),
  'posture.check.created': req('name'),
  'posture.check.deleted': req('name'),
  'transferred.owner.role': NONE,
  'integrated-validator.api.created': req('platform'),
  'integrated-validator.api.updated': req('platform'),
  'integrated-validator.api.deleted': req('platform'),
  'integrated-validator.api.enabled': req('platform'),
  'integrated-validator.api.disabled': req('platform'),
  'integrated-validator.api.disabled-by-system': { required: s('platform'), optional: s('reason') },
  'integrated-validator.host-check.approved': { required: s('platform'), optional: s('name') },
  'integrated-validator.host-check.denied': { required: s('platform'), optional: s('name', 'reason') },
  'integrated-validator.peer.stale-grace-started': {
    required: s('platform'),
    optional: { name: 'string', grace_minutes: 'number' },
  },
  'integrated-validator.peer.compliance-bypassed': { required: s('name', 'ip', 'platform'), optional: s('original_reason') },
  'integrated-validator.peer.compliance-bypass-revoked': req('name', 'ip', 'platform'),
  'resource.group.add': req('name', 'resource_name'),
  'resource.group.delete': req('name', 'resource_name'),
  'service.peer.expose': { required: { peer_name: 'string', domain: 'string', auth: 'boolean' } },
  'service.peer.unexpose': req('peer_name', 'domain'),
  'service.peer.expose.expire': req('domain', 'peer_name'),
  'network.resource.create': req('name', 'network_name'),
  'network.resource.update': req('name', 'network_name'),
  'network.resource.delete': req('name', 'network_name'),
  'network.router.create': req('network_name'),
  'network.router.delete': req('network_name'),
  'network.router.update': req('network_name'),
  'network.create': req('name'),
  'network.delete': req('name'),
  'network.update': req('name'),
  'peer.job.create': req('job_type', 'for_peer_name'),
  'account.settings.extra.flow.group.remove': req('group_name'),
  'account.settings.extra.flow.group.add': req('group_name'),
  'identityprovider.create': req('name'),
  'identityprovider.update': req('name'),
  'identityprovider.delete': req('name'),
  'service.create': { required: { domain: 'string', proxy_cluster: 'string', auth: 'boolean' } },
  'service.update': { required: { domain: 'string', proxy_cluster: 'string', auth: 'boolean' } },
  'service.delete': req('domain', 'proxy_cluster'),
  'reseller.msp.created': MSP,
  'reseller.activated': NONE,
  'reseller.msp.deleted': MSP,
  'reseller.msp.unlinked': MSP,
  'reseller.msp.invite.requested': MSP,
  'reseller.msp.invite.accepted': MSP,
  'reseller.msp.invite.declined': MSP,
  'reseller.msp.updated': MSP,
};

function hasType(value: unknown, type: MetaType): boolean {
  if (type === 'string') return typeof value === 'string' && value.trim() !== '';
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === 'boolean';
}

function passing(fields: Record<string, unknown>, keys: Keys): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const [key, type] of Object.entries(keys)) {
    if (!hasType(fields[key], type)) return null;
    out[key] = fields[key];
  }
  return out;
}

export function sentenceMeta(
  code: string | null,
  fields: Record<string, unknown>,
): Record<string, unknown> | null {
  if (!code || !Object.prototype.hasOwnProperty.call(SENTENCE_KEYS, code)) return null;
  const spec = SENTENCE_KEYS[code];
  const required = passing(fields, spec.required ?? {});
  if (!required) return null;
  let alternative: Record<string, unknown> | null = {};
  if (spec.anyOf) {
    alternative = null;
    for (const keys of spec.anyOf) alternative ??= passing(fields, keys);
    if (!alternative) return null;
  }
  const optional: Record<string, unknown> = {};
  for (const [key, type] of Object.entries(spec.optional ?? {})) {
    if (hasType(fields[key], type)) optional[key] = fields[key];
  }
  return { ...optional, ...alternative, ...required };
}

const PEER_ADDED = 'peer added';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export interface ResolvedCode {
  code: string | null;
  visual: string | null;
}

export function resolveActivityCode(ev: Pick<AdminEvent, 'message' | 'meta' | 'raw_json'>): ResolvedCode {
  const fromRaw = asRecord(ev.raw_json).activity_code;
  if (typeof fromRaw === 'string' && fromRaw.trim()) return { code: fromRaw.trim(), visual: fromRaw.trim() };
  const message = String(ev.message ?? '').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(ACTIVITY_CODES, message)) return { code: null, visual: null };
  const entry = ACTIVITY_CODES[message];
  if (typeof entry === 'string') return { code: entry, visual: entry };
  if (message === PEER_ADDED && hasType(asRecord(ev.meta).setup_key_name, 'string')) {
    return { code: 'peer.setupkey.add', visual: 'peer.setupkey.add' };
  }
  return { code: null, visual: entry[0] ?? null };
}

export function capitalise(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

export function initiatorRef(ev: AdminEvent, users: Record<string, UserRef>): UserRef | undefined {
  const id = String(ev.initiator_id ?? '');
  const known = id ? users[id] : undefined;
  if (known?.display_name || known?.email) return known;
  const name = typeof ev.initiator_name === 'string' ? ev.initiator_name : '';
  const email = typeof ev.initiator_email === 'string' ? ev.initiator_email : '';
  return name || email ? { display_name: name, email } : known;
}

export function initiatorName(ev: AdminEvent, users: Record<string, UserRef>): string {
  const initiatorId = ev.initiator_id ? String(ev.initiator_id) : undefined;
  const info = initiatorRef(ev, users);
  if (info?.display_name) return info.display_name;
  if (info?.email) return info.email;
  if (initiatorId === 'sys') return 'System';
  if (initiatorId && !initiatorId.includes('|')) return 'Service Account';
  if (initiatorId) return formatUserId(initiatorId);
  return '-';
}

export function initiatorEmail(ev: AdminEvent, users: Record<string, UserRef>): string {
  const info = initiatorRef(ev, users);
  return info?.display_name && info.email ? info.email : '';
}

export interface NetbirdActivity {
  event: ActivityEvent;
  visualCode: string;
  sentence: boolean;
}

export function toNetbirdActivity(ev: AdminEvent, users: Record<string, UserRef> = {}): NetbirdActivity {
  const { code, visual } = resolveActivityCode(ev);
  const id = String(ev.initiator_id ?? '');
  const ref = initiatorRef(ev, users);
  const name = ref?.display_name || ref?.email || '';
  const meta = asRecord(ev.meta);
  const allowed = sentenceMeta(code, { ...meta, initiator_name: name });
  return {
    visualCode: visual ?? '',
    sentence: !!allowed,
    event: {
      id: String(ev.id ?? ''),
      timestamp: String(ev.timestamp ?? ''),
      activity: capitalise(String(ev.message ?? '').trim()),
      activity_code: allowed ? (code as string) : '',
      initiator_id: id,
      initiator_email: ref?.email || '',
      initiator_name: name,
      target_id: String(ev.target_id ?? ''),
      meta: (allowed ?? {}) as ActivityEvent['meta'],
    },
  };
}

export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}
