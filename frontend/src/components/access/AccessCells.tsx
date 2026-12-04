import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import Badge, { type BadgeVariants } from '@nb/components/Badge';
import FullTooltip from '@nb/components/FullTooltip';
import EmptyRow from '@nb/modules/common-table-rows/EmptyRow';
import { cn } from '@nb/utils/helpers';
import { TargetChips } from '@/components/access/targets';
import {
  grantIsUrgent, REQUEST_STATUS_LABELS, requestedText, requestForDiffers, requestForText, requestTypeLabel, timeLeftText,
} from '@/lib/accessManagement';
import { formatMaybeDate } from '@/lib/logfmt';
import type { AccessRequest, AccessRequestStatus, GrantStatus, GrantTarget, TemporaryAccessGrant } from '@/lib/types';

type Variant = NonNullable<BadgeVariants['variant']>;

const REQUEST_STATUS_VARIANT: Record<AccessRequestStatus, Variant> = {
  pending: 'yellow', approved: 'green', denied: 'red', cancelled: 'gray', expired: 'gray',
};

const GRANT_STATUS_VARIANT: Record<GrantStatus, Variant> = { active: 'green', expired: 'gray', revoked: 'gray', error: 'red' };

const GRANT_STATUS_LABELS: Record<GrantStatus, string> = { active: 'Active', expired: 'Expired', revoked: 'Revoked', error: 'Error' };

export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}

export function SmallBadge({ variant, children, className }: { variant: Variant; children: ReactNode; className?: string }) {
  return <Badge variant={variant} className={cn('!px-2 !py-0.5 w-fit', className)}>{children}</Badge>;
}

export function TwoLines({ top, bottom, className }: { top: ReactNode; bottom?: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="text-sm font-medium text-nb-gray-100 truncate">{top}</div>
      {bottom && <div className="text-[0.76rem] text-nb-gray-400 truncate">{bottom}</div>}
    </div>
  );
}

export function TargetsCell({ targets }: { targets: GrantTarget[] }) {
  return (
    <div className="nb-legacy min-w-0">
      <TargetChips targets={targets} />
    </div>
  );
}

export function RequestStatusBadge({ status }: { status: AccessRequestStatus }) {
  return <SmallBadge variant={REQUEST_STATUS_VARIANT[status]}>{REQUEST_STATUS_LABELS[status]}</SmallBadge>;
}

export function RequestStatusCell({ r, align = 'start' }: { r: AccessRequest; align?: 'start' | 'end' }) {
  return (
    <div className={cn('flex flex-col gap-0.5', align === 'end' ? 'items-end' : 'items-start')}>
      <RequestStatusBadge status={r.status} />
      {r.status !== 'pending' && r.decidedBy && <span className="text-[0.7rem] text-nb-gray-400">by {r.decidedBy}</span>}
    </div>
  );
}

export function RequestTypeBadges({ r }: { r: AccessRequest }) {
  return (
    <>
      <SmallBadge variant={r.kind === 'bypass' ? 'blue' : 'gray'}>{requestTypeLabel(r)}</SmallBadge>
      {r.kind === 'bypass' && r.tempDevice && <SmallBadge variant="yellow">Temp Device</SmallBadge>}
    </>
  );
}

export function RequestForCell({ r }: { r: AccessRequest }) {
  return (
    <div className="whitespace-nowrap">
      <span className="block text-sm text-nb-gray-200">{requestForText(r)}</span>
      {requestForDiffers(r) && <span className="block text-[0.72rem] text-nb-gray-400">Requested {requestedText(r)}</span>}
    </div>
  );
}

export function RequestReasonCell({ reason }: { reason: string }) {
  if (!reason) return <EmptyRow />;
  return <span title={reason} className="block max-w-[220px] truncate text-sm text-nb-gray-300">{reason}</span>;
}

export function DateCell({ value }: { value?: string | null }) {
  return <span className="text-sm text-nb-gray-300 whitespace-nowrap">{formatMaybeDate(value || undefined)}</span>;
}

export function GrantStatusCell({ g }: { g: TemporaryAccessGrant }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <SmallBadge variant={GRANT_STATUS_VARIANT[g.status]}>{GRANT_STATUS_LABELS[g.status]}</SmallBadge>
      {g.status === 'error' && g.lastError && (
        <FullTooltip content={<span className="text-xs max-w-xs block break-words">{g.lastError}</span>}>
          <AlertTriangle size={14} className="text-red-500 cursor-help" aria-label={g.lastError} />
        </FullTooltip>
      )}
    </span>
  );
}

export function TimeLeftText({ g, className }: { g: TemporaryAccessGrant; className?: string }) {
  const now = useNow(1000);
  if (g.status !== 'active') return <EmptyRow />;
  return (
    <span className={cn('text-sm whitespace-nowrap', grantIsUrgent(g, now) ? 'text-amber-500 font-semibold' : 'text-nb-gray-200', className)}>
      {timeLeftText(g.expiresAt, now)}
    </span>
  );
}
