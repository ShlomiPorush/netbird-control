import { useNetbirdCloudStatus } from '@/lib/queries';
import type { CloudStatusIncident, CloudStatusIndicator } from '@/lib/types';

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
