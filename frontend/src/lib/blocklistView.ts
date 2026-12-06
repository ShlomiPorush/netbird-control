import type { BlockedResourceMatch, BlocklistEnforce, BlocklistEntry, BlocklistInput } from './types';

export type BlocklistScope = BlocklistEntry['scope'];
export type BlocklistMode = BlocklistEntry['mode'];

export const ENFORCE_CHIP: Record<Exclude<BlocklistEnforce, 'none'>, string> = {
  disable: 'Disables Existing',
  delete: 'Deletes Existing',
};

export const MODE_OPTIONS: { value: BlocklistMode; label: string }[] = [
  { value: 'block', label: 'Block - nothing matching may be added' },
  { value: 'limit', label: 'Limit width - only small-enough ranges allowed' },
];

export const MAX_PREFIX_OPTIONS = [8, 12, 16, 20, 22, 24, 26, 28, 30, 32].map((n) => ({
  value: String(n),
  label: `/${n}${n === 32 ? ' - single hosts only' : ''}`,
}));

export const SCOPE_OPTIONS: { value: BlocklistScope; label: string }[] = [
  { value: 'all', label: 'All networks' },
  { value: 'only', label: 'Only selected networks' },
  { value: 'except', label: 'All networks except selected' },
];

export const ENFORCE_OPTIONS: { value: BlocklistEnforce; label: string }[] = [
  { value: 'none', label: 'Block new only - don’t touch existing' },
  { value: 'disable', label: 'Disable existing (reversible)' },
  { value: 'delete', label: 'Delete existing (permanent)' },
];

export function scopeLabel(e: Pick<BlocklistEntry, 'scope' | 'networks'>): string {
  if (e.scope === 'all') return 'All Networks';
  const n = e.networks.length;
  return e.scope === 'only' ? `Only ${n} Network${n === 1 ? '' : 's'}` : `All Except ${n}`;
}

export function enforceChip(e: Pick<BlocklistEntry, 'enforce'>): string | null {
  return e.enforce === 'disable' || e.enforce === 'delete' ? ENFORCE_CHIP[e.enforce] : null;
}

export function hasActiveEnforcer(entries: BlocklistEntry[]): boolean {
  return entries.some((e) => e.enabled !== false && !!enforceChip(e));
}

export function blocklistMatches(e: BlocklistEntry, query: string): boolean {
  const q = query.toLowerCase().trim();
  if (!q) return true;
  return (e.value || '').toLowerCase().includes(q) || (e.note || '').toLowerCase().includes(q);
}

export function isIpv4OrCidr(value: string): boolean {
  return /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(\/\d{1,2})?$/.test(value.trim());
}

export interface BlocklistForm {
  value: string;
  note: string;
  scope: BlocklistScope;
  networks: string[];
  enforce: BlocklistEnforce;
  mode: BlocklistMode;
  maxPrefix: number;
}

export function blocklistFormError(f: Pick<BlocklistForm, 'value' | 'mode' | 'scope' | 'networks'>): string {
  if (!f.value.trim()) return 'Enter an IP, CIDR or domain.';
  if (f.mode === 'limit' && !isIpv4OrCidr(f.value)) return 'Limit mode requires an IPv4 address or CIDR range (domains can only be blocked).';
  if (f.scope !== 'all' && !f.networks.length) return 'Select at least one network for this scope.';
  return '';
}

export function blocklistPayload(f: BlocklistForm, entry: BlocklistEntry | null): BlocklistInput {
  return {
    value: f.value.trim(),
    note: f.note.trim(),
    scope: f.scope,
    networks: f.scope === 'all' ? [] : f.networks,
    enforce: f.enforce,
    enabled: entry ? entry.enabled !== false : true,
    mode: f.mode,
    maxPrefix: f.mode === 'limit' ? f.maxPrefix : undefined,
  };
}

export function togglePayload(e: BlocklistEntry): BlocklistInput {
  return {
    value: e.value,
    note: e.note,
    scope: e.scope,
    networks: e.networks,
    enforce: e.enforce,
    enabled: e.enabled === false,
    mode: e.mode,
    maxPrefix: e.mode === 'limit' ? e.maxPrefix : undefined,
  };
}

export function enforceSelection(matches: BlockedResourceMatch[], selected: ReadonlySet<string>) {
  const chosen = matches.filter((m) => selected.has(m.resourceId));
  return {
    ids: chosen.map((m) => m.resourceId),
    deleteCount: chosen.filter((m) => m.action === 'delete').length,
    disableCount: chosen.filter((m) => m.action === 'disable' && m.enabled).length,
  };
}

export function groupMatchesByNetwork(matches: BlockedResourceMatch[]): [string, BlockedResourceMatch[]][] {
  const g = new Map<string, BlockedResourceMatch[]>();
  for (const m of matches) {
    const rows = g.get(m.networkId);
    if (rows) rows.push(m);
    else g.set(m.networkId, [m]);
  }
  return [...g.entries()];
}
