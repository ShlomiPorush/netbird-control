import type { RecertItem, RecertItemStatus } from '@/lib/types';

export const REVIEW_KIND_ORDER = ['bypass', 'perm_user', 'perm_group', 'auto_trusted', 'auto_rule', 'recurring'];

const REVOKE_EFFECT: Record<string, string> = {
  bypass: 'The compliance bypass is removed - the device is blocked until it passes the checks.',
  perm_user: "The user's direct grant of this feature permission is removed immediately (a group may still grant it).",
  perm_group: "The group's grant of this feature permission is removed immediately (members may still have it directly or through another group).",
  auto_trusted: 'Requests from these groups go back to human review.',
  auto_rule: 'This target stops being self-service - requests for it go to human review.',
  recurring: 'The recurring rule is disabled (an active window is torn down immediately).',
};

export const REVIEW_STATUS_LABELS: Record<RecertItemStatus, string> = {
  pending: 'Pending', kept: 'Kept', revoked: 'Revoked',
};

export function reviewKindRank(kind: string): number {
  const i = REVIEW_KIND_ORDER.indexOf(kind);
  return i === -1 ? REVIEW_KIND_ORDER.length : i;
}

export function sortReviewItems(items: RecertItem[]): RecertItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => reviewKindRank(a.item.kind) - reviewKindRank(b.item.kind) || a.index - b.index)
    .map(({ item }) => item);
}

export function reviewKindOptions(items: RecertItem[]): { value: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const it of sortReviewItems(items)) if (!seen.has(it.kind)) seen.set(it.kind, it.kindLabel);
  return [...seen].map(([value, label]) => ({ value, label }));
}

export function revokeMessage(item: Pick<RecertItem, 'kind' | 'label'>): string {
  const effect = REVOKE_EFFECT[item.kind];
  return effect ? `Revoke "${item.label}"? ${effect}` : `Revoke "${item.label}"?`;
}

export interface RoundProgress { total: number; decided: number; percent: number; overdue: boolean }

export function roundProgress(round: { dueAt: string; items: Pick<RecertItem, 'status'>[] }, now: number): RoundProgress {
  const total = round.items.length;
  const decided = round.items.filter((i) => i.status !== 'pending').length;
  return {
    total,
    decided,
    percent: total ? Math.round((decided / total) * 100) : 0,
    overdue: new Date(round.dueAt).getTime() < now,
  };
}

export function reviewItemMatches(item: RecertItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [item.label, item.info, item.kindLabel, item.decidedBy].some((v) => (v || '').toLowerCase().includes(q));
}
