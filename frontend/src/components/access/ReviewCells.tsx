import { AlertTriangle, RotateCcw } from 'lucide-react';
import { SmallBadge } from '@/components/access/AccessCells';
import { REVIEW_STATUS_LABELS } from '@/lib/accessReview';
import { formatMaybeDate } from '@/lib/logfmt';
import type { RecertItem, RecertItemStatus } from '@/lib/types';

const STATUS_VARIANT: Record<RecertItemStatus, 'gray' | 'green' | 'red'> = { pending: 'gray', kept: 'green', revoked: 'red' };

export function ReviewKindBadge({ item }: { item: Pick<RecertItem, 'kind' | 'kindLabel'> }) {
  return (
    <SmallBadge variant={item.kind === 'bypass' ? 'yellow' : 'gray'} className="whitespace-nowrap">
      {item.kind === 'bypass' ? <AlertTriangle size={12} /> : <RotateCcw size={12} />}
      {item.kindLabel}
    </SmallBadge>
  );
}

export function ReviewItemText({ item, className }: { item: Pick<RecertItem, 'label' | 'info'>; className?: string }) {
  return (
    <div className={className}>
      <div className="text-sm text-nb-gray-100 break-words">{item.label}</div>
      {item.info && <div className="mt-0.5 text-[0.78rem] leading-relaxed text-nb-gray-400 break-words">{item.info}</div>}
    </div>
  );
}

export function ReviewDecision({ item, showDate, align = 'start' }: {
  item: Pick<RecertItem, 'status' | 'decidedBy' | 'decidedAt'>;
  showDate?: boolean;
  align?: 'start' | 'end';
}) {
  return (
    <div className={align === 'end' ? 'flex flex-col items-end gap-0.5 text-right' : 'flex flex-col items-start gap-0.5'}>
      <SmallBadge variant={STATUS_VARIANT[item.status]}>{REVIEW_STATUS_LABELS[item.status]}</SmallBadge>
      {item.decidedBy && (
        <span className="text-[0.72rem] text-nb-gray-400">
          by <bdi>{item.decidedBy}</bdi>{showDate && item.decidedAt ? ` · ${formatMaybeDate(item.decidedAt)}` : ''}
        </span>
      )}
    </div>
  );
}
