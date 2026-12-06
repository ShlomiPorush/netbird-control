import { Check, X } from 'lucide-react';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@nb/components/HoverCard';
import { cn } from '@/lib/cn';
import { READINESS_CHECKS, readinessChecks } from '@/lib/mspTenants';
import type { TenantReadiness } from '@/lib/types';

export function ReadinessList({ readiness, className }: { readiness: TenantReadiness; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)} data-testid="tenant-readiness-list">
      {readinessChecks(readiness).map((c) => (
        <div key={c.key} className="flex items-center gap-2 text-[0.82rem]">
          {c.ok
            ? <Check size={14} className="shrink-0 text-green-500" />
            : <X size={14} className="shrink-0 text-nb-gray-400" />}
          <span className={cn('truncate', c.ok ? 'text-nb-gray-200' : 'text-nb-gray-400')}>{c.label}</span>
        </div>
      ))}
    </div>
  );
}

export function ReadinessBadge({ readiness }: { readiness: TenantReadiness }) {
  const done = readinessChecks(readiness).filter((c) => c.ok).length;
  const all = done === READINESS_CHECKS.length;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-1 text-[0.75rem] font-medium cursor-default whitespace-nowrap',
        all
          ? 'bg-green-500/10 text-green-600 border-green-500/30 dark:text-green-500'
          : 'bg-netbird/10 text-netbird border-netbird/30',
      )}
      data-testid="tenant-readiness"
    >
      {done}/{READINESS_CHECKS.length}
    </span>
  );
}

export function ReadinessChip({ readiness }: { readiness: TenantReadiness }) {
  return (
    <div className="flex">
      <HoverCard openDelay={200} closeDelay={100}>
        <HoverCardTrigger>
          <ReadinessBadge readiness={readiness} />
        </HoverCardTrigger>
        <HoverCardContent className="px-4 py-3 w-[220px]" onClick={(e) => e.stopPropagation()}>
          <div className="text-[0.68rem] font-medium uppercase tracking-wide text-nb-gray-400 mb-1.5">Readiness</div>
          <ReadinessList readiness={readiness} />
        </HoverCardContent>
      </HoverCard>
    </div>
  );
}
