import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Wrench, XCircle } from 'lucide-react';
import Breadcrumbs from '@nb/components/Breadcrumbs';
import Paragraph from '@nb/components/Paragraph';
import { cn } from '@nb/utils/helpers';

export function OpsPageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="p-default py-6">
      <Breadcrumbs>
        <Breadcrumbs.Item href="/operations" label="Operations" icon={<Wrench size={13} />} />
        <Breadcrumbs.Item label={title} active />
      </Breadcrumbs>
      <h1>{title}</h1>
      {children && <Paragraph>{children}</Paragraph>}
    </div>
  );
}

export function LegacyOpsPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <OpsPageHeader title={title} />
      <div className="p-default pb-8">
        <div className="nb-legacy">{children}</div>
      </div>
    </>
  );
}

export function HealthTile({ label, value, sub, warn, testId }: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  warn?: boolean;
  testId?: string;
}) {
  return (
    <div
      className={cn('rounded-lg border bg-nb-gray-940/40 p-4 flex flex-col gap-1 min-w-0', warn ? 'border-yellow-500/40' : 'border-nb-gray-900')}
      data-testid={testId}
    >
      <div className="text-xs text-nb-gray-400">{label}</div>
      <div className={cn('text-xl font-medium tabular-nums break-words', warn ? 'text-yellow-600 dark:text-yellow-400' : 'text-nb-gray-100')}>{value}</div>
      {sub && <div className="text-xs leading-snug text-nb-gray-400 break-words">{sub}</div>}
    </div>
  );
}

export function TileGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3', className)}>{children}</div>;
}

export function OpsSection({ title, description, action, children, testId }: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section className="flex flex-col gap-3 min-w-0" data-testid={testId}>
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-base font-medium text-nb-gray-100 flex items-center gap-2">{title}</h2>
          {description && <p className="text-sm text-nb-gray-400 mt-0.5">{description}</p>}
        </div>
        {action && <div className="text-xs text-nb-gray-400">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-lg border border-nb-gray-900 bg-nb-gray-940/40 p-4 min-w-0', className)}>{children}</div>;
}

export function StatusLine({ ok, warn, label, detail }: { ok: boolean | null; warn?: boolean; label: string; detail?: ReactNode }) {
  const icon = ok === null ? <AlertTriangle size={16} className="text-nb-gray-400" />
    : ok ? <CheckCircle2 size={16} className="text-green-500" />
      : warn ? <AlertTriangle size={16} className="text-yellow-600 dark:text-yellow-400" /> : <XCircle size={16} className="text-red-500" />;
  return (
    <div className="flex items-start gap-2.5 py-1.5">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0">
        <div className="text-sm font-medium text-nb-gray-100">{label}</div>
        {detail && <div className="text-[0.8rem] text-nb-gray-400 break-words">{detail}</div>}
      </div>
    </div>
  );
}
