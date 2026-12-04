import { AlertTriangle, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useNetbirdCloudStatus } from '@/lib/queries';
import { formatTimestamp } from '@/lib/logfmt';
import type { CloudStatusIncident, CloudStatusIndicator } from '@/lib/types';
import { Badge, Card } from '@/components/ui';

export type Severity = 'ok' | 'warn' | 'bad' | 'unknown';

export const SEVERITY: Record<CloudStatusIndicator, Severity> = {
  none: 'ok', minor: 'warn', maintenance: 'warn', major: 'bad', critical: 'bad', unknown: 'unknown',
};

const COMPONENT_STATUS: Record<string, { label: string; severity: Severity }> = {
  operational: { label: 'Operational', severity: 'ok' },
  degraded_performance: { label: 'Degraded', severity: 'warn' },
  under_maintenance: { label: 'Maintenance', severity: 'warn' },
  partial_outage: { label: 'Partial Outage', severity: 'bad' },
  major_outage: { label: 'Major Outage', severity: 'bad' },
  full_outage: { label: 'Full Outage', severity: 'bad' },
};

export const DOT: Record<Severity, string> = {
  ok: 'bg-green-500', warn: 'bg-amber-500', bad: 'bg-red-500', unknown: 'bg-nb-gray-400',
};

function titleCase(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function componentStatus(status: string) {
  return COMPONENT_STATUS[status] || { label: titleCase(status || 'unknown'), severity: 'unknown' as Severity };
}

const isImpaired = (severity: Severity) => severity === 'warn' || severity === 'bad';

function ExternalA({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={cn('inline-flex items-center gap-1 text-netbird hover:underline', className)}>
      {children} <ExternalLink size={12} />
    </a>
  );
}

function IncidentRow({ incident }: { incident: CloudStatusIncident }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-medium text-nb-gray-900 dark:text-nb-gray-50">{incident.name}</span>
        {incident.status && <Badge tone={incident.impact === 'major' || incident.impact === 'critical' ? 'red' : 'orange'}>{titleCase(incident.status)}</Badge>}
      </div>
      {incident.latestUpdate && <p className="mt-0.5 text-[0.8rem] text-nb-gray-600 dark:text-nb-gray-300 line-clamp-2">{incident.latestUpdate}</p>}
      <div className="mt-0.5 text-[0.74rem] text-nb-gray-500">
        {incident.startedAt && <>Started {formatTimestamp(incident.startedAt)} · </>}
        <ExternalA href={incident.url}>Details</ExternalA>
      </div>
    </div>
  );
}

function QuietStatusLine({ known, className }: { known: boolean; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-nb-gray-200 dark:border-nb-gray-800 px-4 py-2.5 text-sm', className)}>
      <span className="flex min-w-0 items-start gap-2">
        <span className={cn('mt-1.5 h-2 w-2 rounded-full shrink-0', known ? DOT.ok : DOT.unknown)} />
        <span className="min-w-0 text-nb-gray-800 dark:text-nb-gray-100">
          {known ? 'NetBird Cloud: No Known Issues' : 'NetBird Cloud: Status Unknown (the status page could not be read)'}
        </span>
      </span>
      <ExternalA href="https://status.netbird.io/" className="text-[0.8rem]">status.netbird.io</ExternalA>
    </div>
  );
}

export type CloudStatusAlert = {
  title: string;
  affected: string;
  incidents: CloudStatusIncident[];
  pageUrl: string;
  bad: boolean;
};

export function useCloudStatusAlert(): { enabled: boolean; known: boolean; alert: CloudStatusAlert | null } {
  const { data } = useNetbirdCloudStatus();
  const s = data?.enabled ? data.summary : undefined;
  if (!s) return { enabled: !!data?.enabled, known: false, alert: null };
  const affected = s.components.filter((c) => isImpaired(componentStatus(c.status).severity));
  const overallImpaired = isImpaired(SEVERITY[s.indicator]);
  if (!s.incidents.length && !affected.length && !overallImpaired) return { enabled: true, known: true, alert: null };
  return {
    enabled: true,
    known: true,
    alert: {
      title: `NetBird Cloud: ${(overallImpaired && s.description) || 'Service Issue'}`,
      affected: affected.map((c) => `${c.name} (${componentStatus(c.status).label})`).join(', '),
      incidents: s.incidents,
      pageUrl: s.pageUrl,
      bad: SEVERITY[s.indicator] === 'bad' || affected.some((c) => componentStatus(c.status).severity === 'bad'),
    },
  };
}

export function incidentStatusLabel(status: string): string {
  return titleCase(status);
}

export function CloudStatusBanner({ className, showQuiet = false }: { className?: string; showQuiet?: boolean }) {
  const { enabled, known, alert } = useCloudStatusAlert();
  if (!enabled) return null;
  if (!alert) return showQuiet ? <QuietStatusLine known={known} className={className} /> : null;
  return (
    <Card className={cn('p-4 md:p-5 border-l-4', alert.bad ? 'border-l-red-500' : 'border-l-amber-500', className)}>
      <div className="flex items-start gap-3">
        <AlertTriangle size={18} className={cn('shrink-0 mt-0.5', alert.bad ? 'text-red-500' : 'text-amber-500')} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 className="text-base font-bold tracking-tight text-nb-gray-900 dark:text-nb-gray-50">{alert.title}</h2>
            <ExternalA href={alert.pageUrl} className="text-sm">status.netbird.io</ExternalA>
          </div>
          {alert.affected && (
            <p className="mt-0.5 text-[0.82rem] text-nb-gray-600 dark:text-nb-gray-300">Affected: {alert.affected}</p>
          )}
          {alert.incidents.length > 0 && (
            <div className="mt-3 flex flex-col gap-3">
              {alert.incidents.map((i) => <IncidentRow key={i.id} incident={i} />)}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
