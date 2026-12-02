import type {
  CreateProxyServiceInput,
  EditableProxyService,
  EditableProxyTarget,
  ProxyCluster,
  ProxyDomain,
  ProxyProtectionInput,
  ProxyTargetInput,
  ProxyTargetOptions,
  UpdateProxyServiceInput,
} from './types';
import { isValidCidr, isValidIp, singleAddressOf, toCidr } from './cidr.ts';

export const DOMAIN_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

export type TargetKind = 'peer' | 'resource' | 'cluster' | 'container';
export type AccessAction = 'inherit' | 'bypass' | 'block';

export interface TargetDraft {
  kind: TargetKind;
  targetType: string;
  refId: string;
  refLabel: string;
  resolvedHost: string;
  networkId?: string;
  os?: string;
  protocol: string;
  port: string;
  path: string;
  enabled: boolean;
  skipTlsVerify: boolean;
  preservePath: boolean;
  accessAction?: AccessAction;
  stored?: { host: string; direct: boolean };
}

export type TargetPick = Pick<TargetDraft, 'kind' | 'targetType' | 'refId' | 'refLabel' | 'resolvedHost' | 'os' | 'networkId'>;

export const L4_MODES = ['tcp', 'udp', 'tls'];
export const isL4Mode = (mode: string | undefined) => L4_MODES.includes(mode || 'http');

export const normPath = (p: string) => {
  const t = p.trim();
  if (!t) return '/';
  return t.startsWith('/') ? t : `/${t}`;
};

const hasLocation = (path: string) => !!path.trim() && path.trim() !== '/';

export function samePick(a: TargetPick | null | undefined, b: TargetPick | null | undefined): boolean {
  if (!a || !b) return false;
  if (a.kind !== b.kind) return false;
  if (a.kind === 'container') return true;
  return a.refId === b.refId && a.targetType === b.targetType;
}

export function draftFromStored(t: EditableProxyTarget, serviceCluster: string): TargetDraft {
  const common = {
    protocol: t.protocol || 'http',
    port: t.port ? String(t.port) : '',
    path: t.path || '',
    enabled: t.enabled !== false,
    skipTlsVerify: !!t.skipTlsVerify,
    preservePath: !!t.preservePath,
    accessAction: t.accessAction,
  };
  if (t.target_type === 'cluster') {
    const id = t.target_id || serviceCluster;
    return { ...common, kind: 'cluster', targetType: 'cluster', refId: id, refLabel: id, resolvedHost: t.host || '' };
  }
  const held = t.direct || (t.target_type === 'subnet' && !!t.host);
  return {
    ...common,
    kind: t.target_type === 'peer' ? 'peer' : 'resource',
    targetType: t.target_type,
    refId: t.target_id,
    refLabel: '',
    resolvedHost: held && t.host ? t.host : '',
    ...(t.host || t.direct ? { stored: { host: t.host || '', direct: !!t.direct } } : {}),
  };
}

export function targetLabel(d: TargetDraft, opts: ProxyTargetOptions | undefined): string {
  if (d.kind === 'peer') return opts?.peers.find((p) => p.id === d.refId)?.name || d.refLabel || d.refId;
  if (d.kind === 'resource') return opts?.resources.find((r) => r.id === d.refId)?.name || d.refLabel || d.refId;
  return d.refLabel || d.refId;
}

export function targetHost(d: TargetDraft, opts: ProxyTargetOptions | undefined): string {
  if (d.resolvedHost) return d.resolvedHost;
  if (d.kind === 'peer') {
    const p = opts?.peers.find((x) => x.id === d.refId);
    return p?.dns || p?.ip || d.refId;
  }
  if (d.kind === 'resource') return opts?.resources.find((r) => r.id === d.refId)?.address || d.refId;
  return d.refId;
}

export function targetOs(d: TargetDraft, opts: ProxyTargetOptions | undefined): string {
  if (d.kind !== 'peer') return '';
  return d.os || opts?.peers.find((p) => p.id === d.refId)?.os || '';
}

export function targetDestination(d: TargetDraft, opts: ProxyTargetOptions | undefined): string {
  return `${d.protocol}://${targetHost(d, opts)}${d.port ? `:${d.port}` : ''}`;
}

export function draftToInput(d: TargetDraft): ProxyTargetInput & { target_type?: string; direct?: boolean } {
  const location = hasLocation(d.path) ? { path: normPath(d.path) } : {};
  const ref = d.kind === 'cluster'
    ? { type: 'cluster' as const, target_type: 'cluster', id: d.refId, host: d.resolvedHost.trim() }
    : d.kind === 'container'
      ? { type: 'container' as const, networkId: d.networkId, containerDomain: d.resolvedHost.trim().toLowerCase() }
      : {
        type: d.targetType as ProxyTargetInput['type'],
        target_type: d.targetType,
        id: d.refId,
        ...(d.stored?.host ? { host: d.stored.host } : {}),
        ...(d.stored?.direct ? { direct: true } : {}),
      };
  return {
    ...ref,
    port: parseInt(d.port, 10) || (d.protocol === 'https' ? 443 : 80),
    protocol: d.protocol,
    ...location,
    enabled: d.enabled,
    ...(d.skipTlsVerify && d.protocol === 'https' ? { skipTlsVerify: true } : {}),
    ...(d.preservePath && hasLocation(d.path) ? { preservePath: true } : {}),
    ...(d.accessAction ? { accessAction: d.accessAction } : {}),
  };
}

export interface TargetFormInput {
  pick: TargetPick | null;
  clusterHost: string;
  containerNetworkId: string;
  containerDomain: string;
  protocol: string;
  port: string;
  path: string;
  accessAction: AccessAction | undefined;
  taken: string[];
  isPrivate: boolean;
}

export function targetFormError(f: TargetFormInput): string {
  if (!f.pick) return 'Choose where the proxy should forward incoming requests.';
  if (f.pick.kind === 'cluster' && !f.clusterHost.trim()) return 'Enter the host the proxy should dial.';
  if (f.pick.kind === 'container' && !f.containerNetworkId) return 'Choose the network of the Docker host.';
  if (f.pick.kind === 'container' && !DOMAIN_RE.test(f.containerDomain.trim().toLowerCase())) {
    return 'Enter the container DNS name in domain format (e.g. grafana.internal).';
  }
  const port = f.port.trim() ? Number(f.port) : f.protocol === 'https' ? 443 : 80;
  if (!(Number.isInteger(port) && port >= 1 && port <= 65535)) return 'Enter a valid port (1-65535).';
  if (f.taken.includes(normPath(f.path))) {
    return 'This location is already used by another target and cannot be added. Please use a different location.';
  }
  if (f.isPrivate && f.accessAction === 'bypass') return "Bypass Authentication isn't available on a NetBird-Only service.";
  return '';
}

export function takenPaths(targets: TargetDraft[], editingIndex: number | null): string[] {
  return targets.filter((_, i) => i !== editingIndex).map((t) => normPath(t.path));
}

export type RuleAction = 'allow' | 'block';
export type RuleType = 'country' | 'ip' | 'cidr';
export interface RuleDraft {
  id: number;
  action: RuleAction;
  type: RuleType;
  value: string;
  raw?: string;
}

export interface ProxyAccess {
  allowedCidrs: string[];
  blockedCidrs: string[];
  allowedCountries: string[];
  blockedCountries: string[];
  crowdsec: string;
}

let ruleSeq = 0;
export const nextRuleId = () => ++ruleSeq;

export function rulesFromAccess(a: Omit<ProxyAccess, 'crowdsec'>): RuleDraft[] {
  const out: RuleDraft[] = [];
  for (const c of a.allowedCountries) out.push({ id: nextRuleId(), action: 'allow', type: 'country', value: c.toUpperCase(), raw: c });
  for (const c of a.blockedCountries) out.push({ id: nextRuleId(), action: 'block', type: 'country', value: c.toUpperCase(), raw: c });
  const cidr = (action: RuleAction) => (v: string) => {
    const single = singleAddressOf(v);
    if (single) out.push({ id: nextRuleId(), action, type: 'ip', value: single, raw: v });
    else if (v.includes('/')) out.push({ id: nextRuleId(), action, type: 'cidr', value: v, raw: v });
    else out.push({ id: nextRuleId(), action, type: 'ip', value: v, raw: v });
  };
  a.allowedCidrs.forEach(cidr('allow'));
  a.blockedCidrs.forEach(cidr('block'));
  return out;
}

export function updateRule(rule: RuleDraft, patch: Partial<Pick<RuleDraft, 'action' | 'type' | 'value'>>): RuleDraft {
  if (patch.type !== undefined && patch.type !== rule.type) return { id: rule.id, action: rule.action, type: patch.type, value: '' };
  if (patch.value !== undefined && patch.value !== rule.value) return { id: rule.id, action: patch.action ?? rule.action, type: rule.type, value: patch.value };
  return { ...rule, ...(patch.action ? { action: patch.action } : {}) };
}

export function ruleError(rule: RuleDraft): string {
  const v = rule.value.trim();
  if (rule.raw !== undefined || rule.type === 'country' || !v) return '';
  if (rule.type === 'ip') {
    return isValidIp(v) || isValidCidr(v) ? '' : 'Please enter a valid IP address, e.g., 85.203.15.42 or 2001:db8::1';
  }
  return isValidCidr(v) ? '' : 'Please enter a valid CIDR block, e.g., 74.125.0.0/16 or 2001:db8::/64';
}

export const rulesHaveErrors = (rules: RuleDraft[]) => rules.some((r) => !!ruleError(r));

export function rulesToAccess(rules: RuleDraft[], crowdsec: string): ProxyAccess {
  const a: ProxyAccess = { allowedCidrs: [], blockedCidrs: [], allowedCountries: [], blockedCountries: [], crowdsec };
  for (const r of rules) {
    const v = r.value.trim();
    if (!v) continue;
    if (r.type === 'country') (r.action === 'allow' ? a.allowedCountries : a.blockedCountries).push(r.raw ?? v.toUpperCase());
    else (r.action === 'allow' ? a.allowedCidrs : a.blockedCidrs).push(r.raw ?? (r.type === 'ip' ? toCidr(v) : v));
  }
  return a;
}

export interface SecretState { enabled: boolean; value?: string }
export interface HeaderDraft { enabled: boolean; header: string; value: string; existing: boolean }

export interface ProtectionState {
  isPrivate: boolean;
  accessGroups: string[];
  sso: { enabled: boolean; groups: string[] };
  password: SecretState;
  pin: SecretState;
  headers: HeaderDraft[];
  rules: RuleDraft[];
  crowdsec: string;
}

export const emptyProtection = (): ProtectionState => ({
  isPrivate: false,
  accessGroups: [],
  sso: { enabled: false, groups: [] },
  password: { enabled: false },
  pin: { enabled: false },
  headers: [],
  rules: [],
  crowdsec: 'off',
});

export function protectionFromService(s: EditableProxyService): ProtectionState {
  return {
    isPrivate: s.private,
    accessGroups: s.accessGroups.slice(),
    sso: { enabled: s.auth.sso.enabled, groups: s.auth.sso.groups.slice() },
    password: { enabled: s.auth.password.enabled },
    pin: { enabled: s.auth.pin.enabled },
    headers: s.auth.headers.map((h) => ({ enabled: h.enabled, header: h.header, value: '', existing: true })),
    rules: rulesFromAccess(s.access),
    crowdsec: s.access.crowdsec || 'off',
  };
}

export const applySecretEdit = (current: SecretState, next: SecretState): SecretState =>
  next.enabled ? { enabled: true, ...(next.value || current.value ? { value: next.value || current.value } : {}) } : { enabled: false };

export const hasRestrictions = (p: ProtectionState) => p.rules.some((r) => r.value.trim()) || p.crowdsec === 'enforce';
export const hasProtection = (p: ProtectionState) =>
  p.isPrivate || p.sso.enabled || p.password.enabled || p.pin.enabled || p.headers.length > 0 || hasRestrictions(p);

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((v) => b.includes(v));

const secretInput = (s: SecretState) => ({ enabled: s.enabled, ...(s.enabled && s.value ? { value: s.value } : {}) });
const headersInput = (headers: HeaderDraft[]) =>
  headers.map((h) => ({ enabled: h.enabled, header: h.header, ...(h.value ? { value: h.value } : {}) }));

export function fullProtection(p: ProtectionState): ProxyProtectionInput {
  return {
    private: p.isPrivate,
    accessGroups: p.accessGroups,
    auth: {
      sso: { enabled: p.sso.enabled, groups: p.sso.groups },
      password: secretInput(p.password),
      pin: secretInput(p.pin),
      headers: headersInput(p.headers),
    },
    access: rulesToAccess(p.rules, p.crowdsec),
  };
}

export function changedAuth(p: ProtectionState, base: ProtectionState): UpdateProxyServiceInput['auth'] | undefined {
  const auth: NonNullable<UpdateProxyServiceInput['auth']> = {};
  if (p.sso.enabled !== base.sso.enabled || !sameSet(p.sso.groups, base.sso.groups)) {
    auth.sso = { enabled: p.sso.enabled, groups: p.sso.groups };
  }
  if (p.password.enabled !== base.password.enabled || (p.password.enabled && !!p.password.value)) auth.password = secretInput(p.password);
  if (p.pin.enabled !== base.pin.enabled || (p.pin.enabled && !!p.pin.value)) auth.pin = secretInput(p.pin);
  const headersChanged = p.headers.length !== base.headers.length
    || p.headers.some((h, i) => !!h.value || !h.existing || h.header !== base.headers[i].header || h.enabled !== base.headers[i].enabled);
  if (headersChanged) auth.headers = headersInput(p.headers);
  return Object.keys(auth).length ? auth : undefined;
}

export function changedAccess(p: ProtectionState, stored: ProxyAccess): ProxyAccess | undefined {
  const next = rulesToAccess(p.rules, p.crowdsec);
  const same = sameList(next.allowedCidrs, stored.allowedCidrs)
    && sameList(next.blockedCidrs, stored.blockedCidrs)
    && sameList(next.allowedCountries, stored.allowedCountries)
    && sameList(next.blockedCountries, stored.blockedCountries)
    && next.crowdsec === (stored.crowdsec || 'off');
  return same ? undefined : next;
}

export interface EditForm {
  name: string;
  enabled: boolean;
  targets: TargetDraft[];
  protection: ProtectionState;
  passHostHeader: boolean;
  rewriteRedirects: boolean;
}

export interface EditBaseline {
  service: EditableProxyService;
  targets: TargetDraft[];
  protection: ProtectionState;
}

export function editBaseline(service: EditableProxyService): EditBaseline {
  return {
    service,
    targets: service.targets.map((t) => draftFromStored(t, service.cluster)),
    protection: protectionFromService(service),
  };
}

const wireTargets = (targets: TargetDraft[]) => JSON.stringify(targets.map(draftToInput));

export function buildEditPatch(base: EditBaseline, form: EditForm): { patch: UpdateProxyServiceInput; changed: boolean } {
  const s = base.service;
  const l4 = isL4Mode(s.mode);
  const patch: UpdateProxyServiceInput = { domain: s.domain };
  const name = form.name.trim();
  if (name && name !== s.name) patch.name = name;
  if (form.enabled !== s.enabled) patch.enabled = form.enabled;
  if (!l4) {
    if (wireTargets(form.targets) !== wireTargets(base.targets)) patch.targets = form.targets.map(draftToInput);
    if (form.protection.isPrivate !== base.protection.isPrivate || !sameSet(form.protection.accessGroups, base.protection.accessGroups)) {
      patch.private = form.protection.isPrivate;
      patch.accessGroups = form.protection.accessGroups;
    }
    const auth = changedAuth(form.protection, base.protection);
    if (auth) patch.auth = auth;
    if (form.passHostHeader !== !!s.passHostHeader) patch.passHostHeader = form.passHostHeader;
    if (form.rewriteRedirects !== !!s.rewriteRedirects) patch.rewriteRedirects = form.rewriteRedirects;
  }
  const access = changedAccess(form.protection, s.access);
  if (access) patch.access = access;
  return { patch, changed: Object.keys(patch).some((k) => k !== 'domain') };
}

export function buildCreateInput(input: {
  name: string;
  domain: string;
  cluster: string;
  targets: TargetDraft[];
  protection: ProtectionState;
  passHostHeader: boolean;
  rewriteRedirects: boolean;
}): CreateProxyServiceInput {
  return {
    ...(input.name.trim() ? { name: input.name.trim() } : {}),
    domain: input.domain,
    cluster: input.cluster,
    targets: input.targets.map(draftToInput),
    passHostHeader: input.passHostHeader,
    rewriteRedirects: input.rewriteRedirects,
    ...fullProtection(input.protection),
  };
}

export interface ConfirmText { title: string; message: string }

const NO_PROTECTION = 'This service has no authentication or access control rules configured. It will be publicly accessible to everyone on the internet. Are you sure you want to continue?';

export function protectionConfirm(p: ProtectionState, targets: TargetDraft[]): ConfirmText | null {
  const bypassPaths = p.isPrivate ? [] : targets.filter((t) => t.enabled && t.accessAction === 'bypass').map((t) => normPath(t.path));
  const restricted = hasRestrictions(p);
  const protectedService = hasProtection(p);
  if (!protectedService || (bypassPaths.includes('/') && !restricted)) {
    return {
      title: 'No Protection Configured',
      message: protectedService
        ? 'A target on "/" bypasses authentication and no access control rules are configured (CrowdSec Observe only logs), so the whole service will be publicly accessible to everyone on the internet. Are you sure you want to continue?'
        : NO_PROTECTION,
    };
  }
  if (bypassPaths.length) {
    return {
      title: 'Authentication Bypassed',
      message: `Requests to ${bypassPaths.join(', ')} skip this service's authentication.${restricted
        ? ' Access control rules (CIDR, country, CrowdSec Enforce) still apply.'
        : ' No access control rules are configured (CrowdSec Observe only logs), so these paths are open to everyone on the internet.'} Continue?`,
    };
  }
  return null;
}

export function exposeConfirm(p: ProtectionState): ConfirmText | null {
  return hasProtection(p) ? null : { title: 'No Protection Configured', message: NO_PROTECTION };
}

export interface DomainDraft { sub: string; base: string }
export const emptyDomain: DomainDraft = { sub: '', base: '' };

export function composeDomain(d: DomainDraft, domains: ProxyDomain[]): string {
  if (!d.base) return '';
  const entry = domains.find((x) => x.domain === d.base);
  const sub = d.sub.trim().toLowerCase();
  if (entry?.requireSubdomain && !sub) return '';
  return sub ? `${sub}.${d.base}` : d.base;
}

export function clusterForDomain(domains: ProxyDomain[], clusters: ProxyCluster[], base: string): string {
  const entry = domains.find((d) => d.domain === base);
  if (entry?.cluster) return entry.cluster;
  if (entry?.type === 'free' && clusters.some((c) => c.address === entry.domain)) return entry.domain;
  return clusters[0]?.address || '';
}

export function defaultBaseDomain(domains: ProxyDomain[], preferred: string | undefined): string {
  const offered = domains.filter((d) => d.type === 'free' || d.validated);
  return (preferred && offered.find((d) => d.domain === preferred)?.domain) || offered[0]?.domain || '';
}

export function serviceClusters(clusters: ProxyCluster[], cluster: string): ProxyCluster[] {
  if (!cluster) return clusters;
  const own = clusters.filter((c) => c.address === cluster);
  return own.length ? own : [{ id: cluster, address: cluster, type: '', online: true, connectedProxies: 0, private: true, services: 0 }];
}

export interface NamedGroup { id: string; name: string }

export const groupsForIds = (ids: string[], groups: NamedGroup[]): NamedGroup[] =>
  ids.map((id) => groups.find((g) => g.id === id) ?? { id, name: id });

export const groupIds = (groups: { id?: string }[]): string[] => groups.flatMap((g) => (g.id ? [g.id] : []));
