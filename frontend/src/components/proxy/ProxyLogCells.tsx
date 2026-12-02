import { type ReactNode, useState } from 'react';
import type { Table } from '@tanstack/react-table';
import { ShieldAlert } from 'lucide-react';
import Badge from '@nb/components/Badge';
import FullTooltip from '@nb/components/FullTooltip';
import RoundedFlag from '@nb/assets/countries/RoundedFlag';
import { ReverseProxyEventsTimeCell } from '@nb/modules/reverse-proxy/events/ReverseProxyEventsTimeCell';
import type { ProxyAccessLog } from '@/lib/types';

export const isL4Event = (e: Pick<ProxyAccessLog, 'protocol'>) => ['tcp', 'udp', 'tls'].includes(String(e.protocol || '').toLowerCase());

export function crowdsecInfo(e: ProxyAccessLog): { label: string; observe: boolean } | null {
  const v = String(e.metadata?.crowdsec_verdict || '').toLowerCase();
  if (!v) return null;
  const kind = v.replace(/^crowdsec_/, '');
  return { label: `CrowdSec ${kind.charAt(0).toUpperCase()}${kind.slice(1)}`, observe: e.metadata?.crowdsec_mode === 'observe' };
}

export function CrowdSecBadge({ event }: { event: ProxyAccessLog }) {
  const c = crowdsecInfo(event);
  if (!c) return null;
  return (
    <FullTooltip
      interactive={false}
      content={<span className="text-xs">{c.observe ? 'Observe mode: CrowdSec flagged this IP, but the request was allowed and only logged' : 'Blocked by CrowdSec'}</span>}
    >
      <Badge variant={c.observe ? 'netbird' : 'red'} className="cursor-help" data-testid="crowdsec-badge">
        <ShieldAlert size={12} />
        {c.label}{c.observe ? ' · Observe' : ''}
      </Badge>
    </FullTooltip>
  );
}

export function ProxyLogCards({ table, renderExpanded }: { table: Table<ProxyAccessLog>; renderExpanded: (e: ProxyAccessLog) => ReactNode }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: e, id }) => (
        <ProxyLogCard key={id} event={e} renderExpanded={renderExpanded} />
      ))}
    </div>
  );
}

function ProxyLogCard({ event: e, renderExpanded }: { event: ProxyAccessLog; renderExpanded: (e: ProxyAccessLog) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const code = Number(e.status_code) || 0;
  const ok = code >= 200 && code < 400;
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-nb-gray-900 bg-nb-gray-940" data-log-card>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="block w-full min-w-0 p-3 text-left active:bg-nb-gray-930 transition-colors"
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="min-w-0 flex-1 truncate font-mono text-[0.82rem] text-nb-gray-100">{e.host || '-'}{e.path || ''}</span>
          {isL4Event(e) ? <Badge variant="gray" size="xs" className="uppercase">{e.protocol}</Badge> : <Badge variant={ok ? 'green' : 'red'} size="xs">{code || '-'}</Badge>}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-nb-gray-400">
          <ReverseProxyEventsTimeCell timestamp={e.timestamp} className="min-w-0 [&>div]:p-0 [&>div]:flex-row [&>div]:gap-1.5" />
          {e.country_code && <RoundedFlag country={e.country_code} size={11} />}
          <span className="font-mono">{e.source_ip || ''}</span>
          {e.userName && <span className="truncate">{e.userName}</span>}
        </div>
        <CrowdSecLine event={e} />
      </button>
      {open && renderExpanded(e)}
    </div>
  );
}

function CrowdSecLine({ event }: { event: ProxyAccessLog }) {
  if (!crowdsecInfo(event)) return null;
  return <div className="mt-2"><CrowdSecBadge event={event} /></div>;
}
