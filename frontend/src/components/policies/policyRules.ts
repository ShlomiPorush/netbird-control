import type { Policy, PolicyGroupRef, PolicyResourceRef, PolicySaveInput } from '@/lib/types';

export const EDITOR_PROTOCOLS = ['all', 'tcp', 'udp', 'icmp'] as const;

export const isEditorProtocol = (protocol: string) => (EDITOR_PROTOCOLS as readonly string[]).includes(protocol);

export const portsApply = (protocol: string) => protocol === 'tcp' || protocol === 'udp';

const isValidPort = (port: number) => Number.isInteger(port) && port >= 1 && port <= 65535;

export function isValidPortToken(value: string): boolean {
  const token = value.trim();
  if (/^\d{1,5}-\d{1,5}$/.test(token)) {
    const [start, end] = token.split('-').map(Number);
    return isValidPort(start) && isValidPort(end) && start < end;
  }
  return /^\d{1,5}$/.test(token) && isValidPort(Number(token));
}

export function normalizePortToken(value: string): string | null {
  const token = value.trim().replace(/\s*-\s*/g, '-');
  const singlePortRange = /^(\d{1,5})-(\d{1,5})$/.exec(token);
  const normalized =
    singlePortRange && Number(singlePortRange[1]) === Number(singlePortRange[2]) ? singlePortRange[1] : token;
  return isValidPortToken(normalized) ? normalized : null;
}

export function storedPorts(ports: unknown[] | undefined): string[] {
  const tokens = (ports || []).map((port) => String(port).trim()).filter(Boolean);
  return mergePorts([], tokens.map((token) => normalizePortToken(token) ?? token));
}

export function readPortTokens(ports: unknown[]): { ports: string[]; unreadable: string[] } {
  const tokens = ports.map((port) => String(port).trim());
  const unreadable = tokens.filter((token) => normalizePortToken(token) === null).map((token) => token || '(empty)');
  return { ports: mergePorts([], tokens.map(normalizePortToken).filter((token): token is string => token !== null)), unreadable };
}

export function parsePortList(text: string): string[] {
  return readPortTokens(text.replace(/\s*-\s*/g, '-').split(/[,;\s]+/).filter(Boolean)).ports;
}

export function mergePorts(current: string[], added: string[]): string[] {
  const merged = [...current];
  for (const token of added) if (!merged.includes(token)) merged.push(token);
  return merged;
}

function uniqueById<T extends { id: string }>(items: (T | null | undefined)[]): T[] {
  const byId = new Map<string, T>();
  for (const item of items) if (item && item.id && !byId.has(item.id)) byId.set(item.id, item);
  return [...byId.values()];
}

export function policyKey(policy: Policy, index: number): string {
  return policy.id || policy.name || String(index);
}

export function policyResources(policy?: Policy | null): PolicyResourceRef[] {
  return uniqueById((policy?.rules || []).map((rule) => rule.destinationResource));
}

export function rulesLocked(policy?: Policy | null): boolean {
  if (!policy) return false;
  const rules = policy.rules || [];
  if (rules.length > 1) return true;
  const rule = rules[0];
  if (!rule) return false;
  return !!rule.unmodeled
    || (rule.action || 'accept') !== 'accept'
    || (rule.enabled !== false) !== (policy.enabled !== false);
}

export interface PolicyRow {
  id: string;
  name: string;
  description: string;
  profileName?: string;
  enabled: boolean;
  sources: PolicyGroupRef[];
  destinations: PolicyGroupRef[];
  destinationResources: PolicyResourceRef[];
  bidirectional: boolean;
  protocol: string;
  ports: string[];
  postureCheckCount: number;
  policy: Policy;
}

export function policyRows(policies: Policy[]): PolicyRow[] {
  return policies.map((policy, index) => {
    const rules = policy.rules || [];
    const first = rules[0] || {};
    return {
      id: policyKey(policy, index),
      name: policy.name || '',
      description: policy.description || '',
      profileName: policy.profileName,
      enabled: policy.enabled !== false,
      sources: uniqueById(rules.flatMap((rule) => rule.sources || [])),
      destinations: uniqueById(rules.flatMap((rule) => rule.destinations || [])),
      destinationResources: policyResources(policy),
      bidirectional: !!first.bidirectional,
      protocol: first.protocol || 'all',
      ports: first.ports || [],
      postureCheckCount: (policy.postureChecks || []).length,
      policy,
    };
  });
}

export function groupIds(items?: PolicyGroupRef[]): string[] {
  return (items || []).map((group) => group.id).filter(Boolean);
}

export interface PolicyForm {
  name: string;
  description: string;
  enabled: boolean;
  sources: string[];
  destinations: string[];
  protocol: string;
  ports: string[];
  bidirectional: boolean;
  postureChecks: string[];
}

export type EditorMode =
  | { kind: 'create' }
  | { kind: 'edit'; policy: Policy }
  | { kind: 'duplicate'; source: Policy };

export function editorSource(mode: EditorMode): Policy | undefined {
  if (mode.kind === 'edit') return mode.policy;
  if (mode.kind === 'duplicate') return mode.source;
  return undefined;
}

export function editorRulesLocked(mode: EditorMode): boolean {
  if (mode.kind === 'edit') return rulesLocked(mode.policy);
  if (mode.kind === 'duplicate') return !!mode.source.id && rulesLocked(mode.source);
  return false;
}

export function initialForm(mode: EditorMode, initialSources: string[] = []): PolicyForm {
  const source = editorSource(mode);
  const rule = source?.rules?.[0];
  return {
    name: mode.kind === 'duplicate' ? `${mode.source.name || 'Policy'} (copy)` : source?.name || '',
    description: source?.description || '',
    enabled: source ? source.enabled !== false : true,
    sources: source ? groupIds(rule?.sources) : initialSources.slice(),
    destinations: groupIds(rule?.destinations),
    protocol: rule?.protocol || 'all',
    ports: storedPorts(rule?.ports),
    bidirectional: rule ? !!rule.bidirectional : true,
    postureChecks: (source?.postureChecks || []).slice(),
  };
}

export function canContinue(mode: EditorMode, form: PolicyForm): boolean {
  if (editorRulesLocked(mode)) return true;
  const resourceTargeted = policyResources(editorSource(mode)).length > 0;
  return form.sources.length > 0 && (form.destinations.length > 0 || resourceTargeted);
}

export function canSubmit(mode: EditorMode, form: PolicyForm): boolean {
  return !!form.name.trim() && canContinue(mode, form);
}

export function policySaveRequest(mode: EditorMode, form: PolicyForm): { id?: string; payload: PolicySaveInput } {
  const id = mode.kind === 'edit' ? mode.policy.id : undefined;
  const metadata = {
    name: form.name.trim(),
    description: form.description.trim(),
    enabled: form.enabled,
    postureChecks: form.postureChecks.slice(),
  };
  if (editorRulesLocked(mode)) {
    return mode.kind === 'edit'
      ? { id, payload: { ...metadata, preserveRules: true } }
      : { payload: { ...metadata, rulesFromPolicyId: (mode as { source: Policy }).source.id } };
  }
  return {
    id,
    payload: {
      ...metadata,
      sources: form.sources.slice(),
      destinations: form.destinations.slice(),
      destinationResource: policyResources(editorSource(mode))[0],
      protocol: form.protocol,
      ports: portsApply(form.protocol) ? form.ports.slice() : [],
      bidirectional: form.bidirectional,
    },
  };
}
