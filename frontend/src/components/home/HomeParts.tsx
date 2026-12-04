import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import InlineLink from '@nb/components/InlineLink';
import SquareIcon from '@nb/components/SquareIcon';
import { cn } from '@/lib/cn';

export function HomePanel({ title, description, action, children, className, testId }: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <section
      className={cn('rounded-lg border border-nb-gray-900 bg-nb-gray-940/40 p-5 flex flex-col gap-4 min-w-0', className)}
      data-testid={testId}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-nb-gray-100">{title}</h3>
          {description && <p className="text-xs text-nb-gray-400 leading-snug mt-0.5">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function SeeAll({ to }: { to: string }) {
  return (
    <InlineLink href={to} className="text-xs">
      See All <ChevronRight size={12} />
    </InlineLink>
  );
}

export function StatTile({ icon, label, value, sub, to, testId }: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  sub?: string;
  to: string;
  testId?: string;
}) {
  return (
    <Link
      to={to}
      data-testid={testId}
      className="group rounded-lg border border-nb-gray-900 bg-nb-gray-940/40 hover:bg-nb-gray-930/60 transition-colors p-4 flex flex-col gap-3 min-w-0"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <SquareIcon icon={icon} color="gray" size="small" />
        <span className="min-w-0 text-sm leading-tight text-nb-gray-400 group-hover:text-nb-gray-300 transition-colors">{label}</span>
      </div>
      <div className="min-w-0">
        <div className="text-2xl font-medium text-nb-gray-100 tabular-nums">{value}</div>
        {sub && <div className="mt-0.5 text-xs text-nb-gray-400">{sub}</div>}
      </div>
    </Link>
  );
}

export function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-nb-gray-400">{children}</p>;
}

export function AttentionRow({ to, icon, title, detail, badge, danger, trailing, testId }: {
  to: string;
  icon: ReactNode;
  title: string;
  detail?: string;
  badge?: ReactNode;
  danger?: boolean;
  trailing?: ReactNode;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className={cn(
        'relative flex items-center gap-3 rounded-md border px-3 py-2.5 transition-colors',
        danger
          ? 'border-red-500/30 bg-red-500/5 hover:bg-red-500/10'
          : 'border-nb-gray-900 bg-nb-gray-930/40 hover:bg-nb-gray-930',
      )}
    >
      <Link to={to} className="flex min-w-0 flex-1 items-center gap-3 after:absolute after:inset-0 after:rounded-md">
        <span className="shrink-0">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-nb-gray-100 truncate">{title}</span>
          {detail && (
            <span className={cn('block text-xs truncate', danger ? 'text-red-500' : 'text-nb-gray-400')} title={detail}>
              {detail}
            </span>
          )}
        </span>
        {badge}
      </Link>
      {trailing ?? <ChevronRight size={14} className="shrink-0 text-nb-gray-400" />}
    </div>
  );
}
