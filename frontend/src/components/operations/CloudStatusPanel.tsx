import { CloudOff, ExternalLink } from 'lucide-react';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { componentStatus, DOT, incidentStatusLabel, SEVERITY } from '@/components/admin/CloudStatus';
import { OpsSection, Panel } from '@/components/operations/OpsParts';
import { formatTimestamp } from '@/lib/logfmt';
import { useNetbirdCloudStatus } from '@/lib/queries';
import type { CloudStatusIncident } from '@/lib/types';

const STATUS_PAGE = 'https://status.netbird.io/';

function StatusLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-netbird hover:underline">
      {children} <ExternalLink size={12} />
    </a>
  );
}

function Incident({ incident }: { incident: CloudStatusIncident }) {
  const severe = incident.impact === 'major' || incident.impact === 'critical';
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-medium text-nb-gray-100">{incident.name}</span>
        {incident.status && <SmallBadge variant={severe ? 'red' : 'yellow'}>{incidentStatusLabel(incident.status)}</SmallBadge>}
      </div>
      {incident.latestUpdate && <p className="mt-0.5 text-[0.8rem] text-nb-gray-300 line-clamp-2">{incident.latestUpdate}</p>}
      <div className="mt-0.5 text-xs text-nb-gray-400">
        {incident.startedAt && <>Started {formatTimestamp(incident.startedAt)} · </>}
        <StatusLink href={incident.url}>Details</StatusLink>
      </div>
    </div>
  );
}

export function CloudStatusPanel() {
  const { data, isLoading } = useNetbirdCloudStatus();
  if (isLoading || !data?.enabled) return null;
  const s = data.summary;
  return (
    <OpsSection
      title="NetBird Cloud"
      testId="health-cloud"
      action={<>checked {formatTimestamp(data.checkedAt)} · <StatusLink href={STATUS_PAGE}>status.netbird.io</StatusLink></>}
    >
      {!s ? (
        <Panel className="flex items-center gap-2 border-yellow-500/40 text-sm text-yellow-600 dark:text-yellow-400">
          <CloudOff size={16} className="shrink-0" />
          <span className="min-w-0">Status Unknown - the app could not read status.netbird.io{data.error ? `: ${data.error}` : ''}.</span>
        </Panel>
      ) : (
        <Panel>
          <div className="flex items-center gap-2">
            <span className={cn('h-2.5 w-2.5 rounded-full shrink-0', DOT[SEVERITY[s.indicator]])} />
            <span className="text-lg font-medium text-nb-gray-100">{s.description || incidentStatusLabel(s.indicator)}</span>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
            {s.components.map((c) => {
              const st = componentStatus(c.status);
              return (
                <div key={c.name} className="flex items-center gap-2 min-w-0 text-sm">
                  <span className={cn('h-2 w-2 rounded-full shrink-0', DOT[st.severity])} />
                  <span className="min-w-0 truncate text-nb-gray-200" title={c.name}>{c.name}</span>
                  {st.severity !== 'ok' && (
                    <span className={cn('shrink-0 text-xs', st.severity === 'bad' ? 'text-red-600 dark:text-red-400' : 'text-yellow-600 dark:text-yellow-400')}>{st.label}</span>
                  )}
                </div>
              );
            })}
          </div>
          {s.incidents.length > 0 && (
            <div className="mt-4 pt-3 border-t border-nb-gray-900 flex flex-col gap-3">
              {s.incidents.map((i) => <Incident key={i.id} incident={i} />)}
            </div>
          )}
        </Panel>
      )}
    </OpsSection>
  );
}
