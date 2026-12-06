import type { ReactNode } from 'react';
import type { Table } from '@tanstack/react-table';
import { AlertTriangle, Check } from 'lucide-react';
import Badge from '@nb/components/Badge';
import { TenantNameCell } from '@nb/cloud/msp/table/TenantNameCell';
import { TenantPlanCell } from '@nb/cloud/msp/table/TenantPlanCell';
import EmptyRow from '@nb/modules/common-table-rows/EmptyRow';
import { cn } from '@/lib/cn';
import { formatTimestamp } from '@/lib/logfmt';
import { fleetClientsText, fleetServiceUserState, planCellState } from '@/lib/mspTenants';
import type { FleetReportTenant } from '@/lib/types';
import { TenantStatusBadge } from './TenantStatusBadge';

export function FleetUsers({ t }: { t: FleetReportTenant }) {
  return (
    <div className="whitespace-nowrap">
      <span className="block text-sm text-nb-gray-200 tabular-nums">{t.users ? `${t.users.active} / ${t.users.total}` : '-'}</span>
      <span className="block text-[0.72rem] text-nb-gray-400">{t.billedUsers != null ? `${t.billedUsers} billed` : 'billing -'}</span>
    </div>
  );
}

export function FleetPeers({ t }: { t: FleetReportTenant }) {
  return (
    <div className="whitespace-nowrap">
      <span className="block text-sm text-nb-gray-200 tabular-nums">{t.peers.total}</span>
      <span className="block text-[0.72rem]">
        <span className="text-nb-gray-400">{t.peers.online} online</span>
        {t.peers.offline30d > 0 && <span className="text-amber-500"> · {t.peers.offline30d} stale</span>}
      </span>
    </div>
  );
}

export function FleetClients({ t }: { t: FleetReportTenant }) {
  return (
    <div className="whitespace-nowrap">
      <span className="block text-sm text-nb-gray-200 tabular-nums">{fleetClientsText(t)}</span>
      {t.versions.latest && <span className="block text-[0.72rem] text-nb-gray-400">latest v{t.versions.latest}</span>}
    </div>
  );
}

export function FleetIssues({ t }: { t: FleetReportTenant }) {
  if (t.knownIssues <= 0) return <EmptyRow />;
  return (
    <div className="flex">
      <Badge variant="yellow">
        <AlertTriangle size={11} /> {t.knownIssues}
      </Badge>
    </div>
  );
}

function Dot({ on, title }: { on: boolean; title: string }) {
  return (
    <span
      title={title}
      aria-label={title}
      className={cn('inline-block h-2.5 w-2.5 rounded-full shrink-0', on ? 'bg-green-500' : 'bg-nb-gray-700')}
    />
  );
}

export function FleetIntegrations({ t }: { t: FleetReportTenant }) {
  const state = fleetServiceUserState(t.serviceUser);
  const expiry = t.serviceUser.expiresAt ? `Token expires ${formatTimestamp(t.serviceUser.expiresAt)}` : undefined;
  return (
    <div className="flex items-center gap-2 whitespace-nowrap">
      <Dot on={t.webhookEvents} title={`Events webhook ${t.webhookEvents ? 'configured' : 'not configured'}`} />
      <Dot on={t.webhookNotif} title={`Notifications webhook ${t.webhookNotif ? 'configured' : 'not configured'}`} />
      <Dot on={t.telegram} title={`Telegram ${t.telegram ? 'configured' : 'not configured'}`} />
      {state === 'none' && (
        <span className="inline-flex items-center gap-1.5 text-[0.8rem] text-nb-gray-400">
          <span className="h-2 w-2 rounded-full bg-nb-gray-700" /> Not Set
        </span>
      )}
      {state === 'expiring' && (
        <span title={expiry} className="inline-flex items-center gap-1.5 text-[0.8rem] text-amber-500">
          <span className="h-2 w-2 rounded-full bg-amber-500" /> Expiring
        </span>
      )}
      {state === 'ok' && (
        <span title={expiry} className="inline-flex items-center gap-1.5 text-[0.8rem] text-green-500">
          <Check size={13} className="shrink-0" /> OK
        </span>
      )}
    </div>
  );
}

export function FleetLastEvent({ t }: { t: FleetReportTenant }) {
  if (!t.lastEventAt) return <EmptyRow />;
  return <span className="text-sm text-nb-gray-400 whitespace-nowrap">{formatTimestamp(t.lastEventAt)}</span>;
}

export function FleetStatus({ t }: { t: FleetReportTenant }) {
  return (
    <div className="flex">
      <TenantStatusBadge status={t.status} />
    </div>
  );
}

export function FleetCards({ table }: { table: Table<FleetReportTenant> }) {
  return (
    <div className="p-default flex flex-col gap-2.5" data-testid="fleet-cards">
      {table.getRowModel().rows.map(({ original: t }) => (
        <div key={t.id} className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <TenantNameCell tenant={t} />
            </div>
            <TenantStatusBadge status={t.status} />
          </div>
          {planCellState(t.status, t.plan).kind !== 'none' && (
            <div className="mt-2">
              <TenantPlanCell status={t.status} plan={t.plan} />
            </div>
          )}
          <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
            <Labeled label="Users"><FleetUsers t={t} /></Labeled>
            <Labeled label="Peers"><FleetPeers t={t} /></Labeled>
            <Labeled label="Clients"><FleetClients t={t} /></Labeled>
            <Labeled label="Known Issues"><FleetIssues t={t} /></Labeled>
            <Labeled label="Integrations"><FleetIntegrations t={t} /></Labeled>
            <Labeled label="Last Event"><FleetLastEvent t={t} /></Labeled>
          </div>
        </div>
      ))}
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[0.68rem] font-medium uppercase tracking-wide text-nb-gray-400 mb-1">{label}</div>
      {children}
    </div>
  );
}
