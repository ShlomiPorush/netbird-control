import type { Table } from '@tanstack/react-table';
import { Server } from 'lucide-react';
import Badge from '@nb/components/Badge';
import CircleIcon from '@nb/assets/icons/CircleIcon';
import { clusterTypeLabel } from '@nb/modules/reverse-proxy/clusters/ClusterTypeIndicator';
import type { ProxyCluster, ProxyDomain } from '@/lib/types';

const cardClass = 'min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 p-3';

export function ClusterStatusBadge({ online }: { online: boolean }) {
  return <Badge variant={online ? 'green' : 'red'} className="font-normal">{online ? 'Online' : 'Offline'}</Badge>;
}

export function DomainStatusBadge({ validated }: { validated: boolean }) {
  return <Badge variant={validated ? 'green' : 'netbird'} className="font-normal">{validated ? 'Validated' : 'Pending Validation'}</Badge>;
}

export function ClusterCards({ table }: { table: Table<ProxyCluster> }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: c }) => (
        <div key={c.id || c.address} data-row-id={c.id} className={cardClass}>
          <div className="flex items-center gap-2.5 min-w-0">
            <CircleIcon size={8} active={c.online} inactiveDot="red" className="shrink-0" />
            <span className="min-w-0 flex-1 break-all text-sm font-medium text-nb-gray-800 dark:text-nb-gray-100">{c.address || '-'}</span>
            <ClusterStatusBadge online={c.online} />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <Badge variant="gray" size="xs">{clusterTypeLabel(c)}</Badge>
            {c.private && <Badge variant="netbird" size="xs">Private</Badge>}
            <Badge variant="gray" size="xs"><Server size={10} /> {c.services} Service{c.services === 1 ? '' : 's'}</Badge>
          </div>
          <div className="mt-2 text-xs text-nb-gray-400">{c.connectedProxies} Connected Prox{c.connectedProxies === 1 ? 'y' : 'ies'}</div>
        </div>
      ))}
    </div>
  );
}

export function DomainCards({ table }: { table: Table<ProxyDomain> }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: d }) => (
        <div key={d.id || d.domain} data-row-id={d.id || d.domain} className={cardClass}>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="min-w-0 break-all font-mono text-[0.82rem] text-nb-gray-800 dark:text-nb-gray-100">{d.domain}</span>
            <DomainStatusBadge validated={d.validated} />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <Badge variant={d.type === 'custom' ? 'blue-darker' : 'gray'} size="xs">{d.type === 'custom' ? 'Custom' : 'Free'}</Badge>
            {d.requireSubdomain && <Badge variant="gray" size="xs">Subdomains Only</Badge>}
          </div>
          {d.cluster && <div className="mt-2 break-all font-mono text-[0.74rem] text-nb-gray-500">{d.cluster}</div>}
        </div>
      ))}
    </div>
  );
}
