import { isEditorProtocol, readPortTokens } from '@/components/policies/policyRules';
import { ApiError } from '@/lib/api';
import type { PolicyClipboardData } from '@/lib/policyClipboard';
import type { PolicyInput, PolicySourceView, Resource } from '@/lib/types';

export type CreateOutcome = 'policy' | 'unconfirmed';

export const OUTCOME_TEXT: Record<CreateOutcome, string> = {
  policy: "The resource was added, but its access rules weren't all saved. Open the network to finish them.",
  unconfirmed: "NetBird didn't confirm the resource was saved. Check the network before you try again.",
};

export function createOutcome(error: unknown): CreateOutcome | null {
  if (error instanceof ApiError) {
    if (error.code === 'RESOURCE_CREATED_POLICY_FAILED') return 'policy';
    if (error.code === 'RESOURCE_CREATE_FAILED') return null;
    return error.code === 'RESOURCE_UNCONFIRMED' || error.status === 0 || error.status >= 500 ? 'unconfirmed' : null;
  }
  return 'unconfirmed';
}

export const POLICIES_NOT_LOADED = "Access policies couldn't be loaded.";

export function policiesFromResource(resource: Resource | null, forDuplicate = false): PolicyInput[] {
  return (resource?.policies || [])
    .filter((p) => !p.inherited && !(forDuplicate && p.notReproducible))
    .map((p) => ({
      ...(forDuplicate ? {} : { id: p.id }),
      sources: (p.sources || []).map((s) => s.id),
      protocol: p.protocol || 'all',
      ports: (p.ports || []).slice(),
      name: p.name || '',
      description: p.description || '',
      enabled: p.enabled !== false,
      bidirectional: !!p.bidirectional,
      postureChecks: (p.postureChecks || []).slice(),
    }));
}

export type PolicyNaming = { template: string; resourceName: string };

export function suggestedPolicyName({ template, resourceName }: PolicyNaming, protocol: string): string {
  const fallback = resourceName ? `${resourceName} Policy` : 'Policy';
  return template
    .replace(/\{resource\}/gi, resourceName || 'This resource')
    .replace(/\{protocol\}/gi, (protocol || 'all').toUpperCase())
    .trim() || fallback;
}

export function allowedSources(view: PolicySourceView, ids: string[]): string[] {
  const allowed = new Set(view.groups.map((g) => g.id));
  return ids.filter((id) => allowed.has(id));
}

export function startingSources(view: PolicySourceView, ids: string[]): string[] {
  const kept = allowedSources(view, ids);
  if (view.canChoose || kept.length) return kept;
  return view.defaultIds.slice();
}

export function blankPolicy(view: PolicySourceView, naming: PolicyNaming): PolicyInput {
  return {
    sources: startingSources(view, view.defaultIds),
    protocol: 'tcp',
    ports: [],
    name: suggestedPolicyName(naming, 'tcp'),
    description: '',
    enabled: true,
    bidirectional: false,
    postureChecks: [],
  };
}

export function applyPastedPolicy(
  pasted: PolicyClipboardData,
  current: PolicyInput,
  view: PolicySourceView,
  knownCheck: (id: string) => boolean,
): { policy: PolicyInput } | { error: string } {
  const ports = Array.isArray(pasted.ports) ? readPortTokens(pasted.ports) : undefined;
  if (ports && ports.unreadable.length > 0) {
    return { error: `The copied policy wasn't pasted. These ports aren't valid: ${ports.unreadable.join(', ')}.` };
  }
  const next: PolicyInput = { ...current };
  if (typeof pasted.name === 'string' && pasted.name.trim()) next.name = pasted.name;
  if (typeof pasted.description === 'string') next.description = pasted.description;
  if (typeof pasted.enabled === 'boolean') next.enabled = pasted.enabled;
  if (Array.isArray(pasted.postureChecks)) next.postureChecks = pasted.postureChecks.map(String).filter(knownCheck);
  if (typeof pasted.protocol === 'string' && isEditorProtocol(pasted.protocol)) next.protocol = pasted.protocol;
  if (ports) next.ports = ports.ports;
  if (typeof pasted.bidirectional === 'boolean') next.bidirectional = pasted.bidirectional;
  if (!view.canChoose) {
    next.sources = view.defaultIds.slice();
  } else if (Array.isArray(pasted.sources)) {
    const kept = allowedSources(view, pasted.sources.map(String));
    next.sources = kept.length ? kept : allowedSources(view, view.defaultIds);
  }
  return { policy: next };
}

export const stagedPolicyComplete = (policy: PolicyInput) => !!policy.name?.trim() && policy.sources.length > 0;
