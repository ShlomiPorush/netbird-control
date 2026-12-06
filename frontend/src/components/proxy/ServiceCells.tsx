import { useState } from 'react';
import type { Table } from '@tanstack/react-table';
import { ArrowDown, ArrowRight, ArrowUp, ChevronDown, ChevronRight } from 'lucide-react';
import Badge from '@nb/components/Badge';
import ReverseProxyAccessControlCell from '@nb/modules/reverse-proxy/table/ReverseProxyAccessControlCell';
import ReverseProxyActionCell, { type ReverseProxyRowActions } from '@nb/modules/reverse-proxy/table/ReverseProxyActionCell';
import ReverseProxyAuthCell from '@nb/modules/reverse-proxy/table/ReverseProxyAuthCell';
import ReverseProxyNameCell, { hasExpandableTargets } from '@nb/modules/reverse-proxy/table/ReverseProxyNameCell';
import ReverseProxyTargetsCell from '@nb/modules/reverse-proxy/table/ReverseProxyTargetsCell';
import { ReverseProxyTypeCell } from '@nb/modules/reverse-proxy/table/ReverseProxyTypeCell';
import { ReverseProxyTargetProvider } from '@nb/modules/reverse-proxy/targets/ReverseProxyTargetContext';
import { ReverseProxyTargetPath } from '@nb/modules/reverse-proxy/targets/ReverseProxyTargetPath';
import { cn } from '@/lib/cn';
import { formatBytes } from '@/lib/logfmt';
import { serviceStatus, type ServiceStatusTone } from '@/lib/proxyPages';
import type { ProxyCluster, ProxyService, ProxyServiceStats } from '@/lib/types';

const STATUS_VARIANT: Record<ServiceStatusTone, 'gray' | 'netbird' | 'red' | 'green'> = {
  gray: 'gray',
  orange: 'netbird',
  red: 'red',
  green: 'green',
};

export function ServiceStatusBadge({ service }: { service: ProxyService }) {
  const { label, tone } = serviceStatus(service);
  return (
    <div className="flex">
      <Badge variant={STATUS_VARIANT[tone]} className="font-normal" data-testid="service-status">{label}</Badge>
    </div>
  );
}

export function ServiceTrafficCell({ stats }: { stats?: ProxyServiceStats }) {
  if (!stats || !stats.requests) return <span className="text-nb-gray-500 text-sm">-</span>;
  return (
    <div className="whitespace-nowrap">
      <div className="text-sm text-nb-gray-100">
        <span className="font-semibold">{stats.requests}</span> Request{stats.requests === 1 ? '' : 's'}
        {stats.failed > 0 && <span className="text-red-500 text-[0.78rem]"> · {stats.failed} Failed</span>}
      </div>
      <div className="mt-0.5 flex items-center gap-2 text-[0.74rem] text-nb-gray-500">
        <span className="inline-flex items-center gap-1"><ArrowDown size={11} className="text-sky-400" /> {formatBytes(stats.bytesDownload)}</span>
        <span className="inline-flex items-center gap-1"><ArrowUp size={11} className="text-netbird" /> {formatBytes(stats.bytesUpload)}</span>
        {stats.users > 0 && <span>{stats.users} User{stats.users === 1 ? '' : 's'}</span>}
      </div>
    </div>
  );
}

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

type CardsProps = {
  table: Table<ProxyService>;
  actions: ReverseProxyRowActions;
  clusters: ProxyCluster[];
  statsById: Map<string, ProxyServiceStats>;
};

export function ServiceCards({ table, actions, clusters, statsById }: CardsProps) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => (
        <ServiceCard key={row.id} service={row.original} actions={actions} clusters={clusters} stats={statsById.get(row.original.id)} />
      ))}
    </div>
  );
}

function ServiceCard({ service, actions, clusters, stats }: { service: ProxyService; actions: ReverseProxyRowActions; clusters: ProxyCluster[]; stats?: ProxyServiceStats }) {
  const [open, setOpen] = useState(false);
  const expandable = hasExpandableTargets(service);
  const targets = service.targetsDetail ?? [];

  return (
    <div
      data-row-id={service.id}
      className={cn(
        'min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3',
        !service.enabled && 'opacity-50',
      )}
    >
      <div className="flex items-start gap-2 min-w-0">
        <div className="min-w-0 flex-1 text-sm">
          <ReverseProxyNameCell reverseProxy={service} clusters={clusters} showChevron={false} fluid />
        </div>
        <div className="shrink-0 -mr-4" onClick={stop}>
          <ReverseProxyActionCell reverseProxy={service} actions={actions} />
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <ServiceStatusBadge service={service} />
        <ReverseProxyTypeCell reverseProxy={service} />
        <ReverseProxyTargetsCell reverseProxy={service} />
        <ReverseProxyAuthCell reverseProxy={service} onConfigure={() => actions.onEdit(service, 'auth')} />
        <ReverseProxyAccessControlCell reverseProxy={service} onConfigure={() => actions.onEdit(service, 'access-control')} />
      </div>
      {!!stats?.requests && <div className="mt-2.5"><ServiceTrafficCell stats={stats} /></div>}
      {expandable && (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="mt-2.5 -ml-1 inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs text-nb-gray-400 hover:text-nb-gray-200"
            data-testid="service-card-targets"
          >
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {open ? 'Hide Targets' : `Show Targets (${targets.length})`}
          </button>
          {open && (
            <ReverseProxyTargetProvider value={service}>
              <div className="mt-2 flex flex-col gap-2">
                {targets.map((t, i) => (
                  <div key={i} className={cn('rounded-md border border-nb-gray-900 bg-nb-gray-960 p-2.5', !t.enabled && 'opacity-50')}>
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="min-w-0 truncate text-[0.82rem] text-nb-gray-100">{t.name || '-'}</span>
                      <Badge variant={t.enabled ? 'green' : 'gray'} size="xs">{t.enabled ? 'On' : 'Off'}</Badge>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 min-w-0">
                      <ReverseProxyTargetPath target={t} />
                      <ArrowRight size={14} className="text-nb-gray-400 shrink-0" />
                      <span className="min-w-0 break-all font-mono text-[0.78rem] text-nb-gray-300">{t.destination || '-'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </ReverseProxyTargetProvider>
          )}
        </>
      )}
    </div>
  );
}
