import { useState, type ReactNode } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { Loader2 } from 'lucide-react';
import InlineLink from '@nb/components/InlineLink';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import { SmallBadge } from '@/components/access/AccessCells';
import { HealthTile, OpsSection, Panel, StatusLine, TileGrid } from '@/components/operations/OpsParts';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { formatTimestamp } from '@/lib/logfmt';
import {
  gatewaysSummary, remoteApi, type BrowserStatus, type CreatedResource, type CreatedResources, type CreatedResourceState, type RemoteAccessConfig, type RemoteAccessStatus,
} from '@/lib/remoteAccess';

type Variant = 'gray' | 'yellow' | 'green';

const CREATED_STATES: Record<CreatedResourceState, { label: string; variant: Variant }> = {
  creating: { label: 'Creating', variant: 'gray' },
  unknown: { label: 'Unconfirmed', variant: 'yellow' },
  created: { label: 'Active', variant: 'green' },
  kept: { label: 'Kept', variant: 'yellow' },
  failed: { label: 'Failed', variant: 'gray' },
  deleted: { label: 'Removed', variant: 'gray' },
  gone: { label: 'Gone', variant: 'gray' },
};
const CREATED_REASON_STATES: CreatedResourceState[] = ['kept', 'unknown', 'failed', 'gone'];
const IN_USE_STATES: CreatedResourceState[] = ['creating', 'unknown', 'created', 'kept'];

const createdState = (s: CreatedResourceState) => CREATED_STATES[s] || { label: s, variant: 'gray' as Variant };

function GroupLabel({ children }: { children: ReactNode }) {
  return <div className="mt-3 first:mt-0 text-xs font-medium uppercase tracking-wide text-nb-gray-400">{children}</div>;
}

function listNames(items: { name: string; address: string }[], max: number): string {
  const shown = items.slice(0, max).map((e) => `${e.name} (${e.address})`).join(', ');
  return items.length > max ? `${shown} and ${items.length - max} more` : shown;
}

function peerNames(peers: { name: string; connected: boolean }[]): string {
  return peers.map((p) => `${p.name}${p.connected ? '' : ' (offline)'}`).join(', ');
}

function BrowserGateway({ browser }: { browser: BrowserStatus }) {
  const label = !browser.enrolled ? 'Gateway Not Enrolled' : !browser.online ? 'Gateway Offline' : browser.ready ? 'Gateway Online' : 'Not Ready';
  const detail = !browser.enrolled
    ? browser.reason || 'Create a setup key under Remote Browser in Settings → Remote Access and start the remote-browser profile.'
    : browser.ready ? browser.peer?.name : browser.reason;
  return (
    <>
      <GroupLabel>Remote Browser Gateway</GroupLabel>
      <StatusLine ok={browser.ready} warn={browser.enrolled && browser.online} label={label} detail={detail} />
    </>
  );
}

function Gateways({ st, cfg }: { st: RemoteAccessStatus; cfg: RemoteAccessConfig }) {
  return (
    <OpsSection title="Gateways" testId="remote-health-gateways">
      <Panel>
        <GroupLabel>IP Gateway</GroupLabel>
        <StatusLine
          ok={st.gateway.enrolled && st.gateway.online}
          warn={st.gateway.enrolled}
          label={!st.gateway.enrolled ? 'Gateway Not Enrolled' : st.gateway.online ? 'Gateway Online' : 'Gateway Offline'}
          detail={st.gateway.enrolled ? peerNames(st.gateway.peers) : 'Create a setup key in Settings → Remote Access and start the gateway containers.'}
        />
        <StatusLine
          ok={st.guacdReachable}
          label={st.guacdReachable ? 'guacd Reachable' : 'guacd Not Reachable'}
          detail={st.guacdReachable
            ? `${cfg.guacdHost}:${cfg.guacdPort}`
            : `No answer from ${cfg.guacdHost}:${cfg.guacdPort}. Are the gateway containers running (netbird-docker-compose-files/docker-compose-remote-access.yml)?`}
        />
        {st.reachError && <StatusLine ok={false} label="Unreadable Policy Blocks Every Session" detail={st.reachError} />}
        {st.domainRoutes.length > 0 && (
          <StatusLine
            ok={false}
            label="Domain Routes Block Every Session"
            detail={`The gateway receives domain-based routes (${st.domainRoutes.slice(0, 4).map((d) => d.name || d.address).join(', ')}). They can't be bounded to addresses, so all sessions are refused. Change those policies' or routes' groups so they don't include the gateway (often the All group).`}
          />
        )}
        {st.extraReach.length > 0 && (
          <StatusLine
            ok={false}
            warn
            label="The Gateway Reaches More Than You Selected"
            detail={`Other policies or routes give the gateway access to ${listNames(st.extraReach, 5)}. Sessions still need each user's own access, but a compromised gateway could reach these too. Usually caused by policies whose source is All.`}
          />
        )}
        <GroupLabel>Names Gateway (Optional)</GroupLabel>
        <StatusLine
          ok={st.names.gateway.enrolled ? st.names.gateway.online : null}
          warn={st.names.gateway.enrolled}
          label={!st.names.gateway.enrolled ? 'Not Enrolled - Host Names Of Domain Resources Are Refused' : st.names.gateway.online ? 'Gateway Online' : 'Gateway Offline'}
          detail={st.names.gateway.enrolled
            ? peerNames(st.names.gateway.peers)
            : 'Optional. Create a names gateway setup key in Settings → Remote Access and start it with the remote-names profile.'}
        />
        {st.names.gateway.enrolled && (
          <StatusLine
            ok={st.names.guacdReachable}
            label={st.names.guacdReachable ? 'guacd Reachable' : 'guacd Not Reachable'}
            detail={st.names.guacdReachable
              ? `${cfg.namesGuacdHost}:${cfg.namesGuacdPort}`
              : `No answer from ${cfg.namesGuacdHost}:${cfg.namesGuacdPort}. Is the names gateway running (profile remote-names)?`}
          />
        )}
        {st.names.reachError && <StatusLine ok={false} label="Unreadable Policy Blocks Connecting By Name" detail={st.names.reachError} />}
        {st.names.extraReach.length > 0 && (
          <StatusLine
            ok={false}
            label="Address Routes Block Connecting By Name"
            detail={`The names gateway receives address routes (${listNames(st.names.extraReach, 5)}). One of them could capture the address a name resolves to, so connecting by name is refused. Usually caused by policies whose source is All.`}
          />
        )}
        {st.conflicts.length > 0 && (
          <StatusLine
            ok={false}
            warn
            label="Address Conflicts In The Selected Networks"
            detail={(
              <>
                The same address is a resource in more than one network: {st.conflicts.slice(0, 4).map((c) => `${c.address} (${c.networks.join(', ')})`).join('; ')}
                {st.conflicts.length > 4 ? ` and ${st.conflicts.length - 4} more` : ''}. Sessions to such an address are refused while the gateways can reach more than one of them. Fix it on the <InlineLink href="/networks">Networks</InlineLink> page.
              </>
            )}
          />
        )}
        {st.membership && st.membership.removed.length > 0 && (
          <StatusLine
            ok={false}
            warn
            label="Members Added Outside NetBird Control Were Removed"
            detail={`${st.membership.removed.slice(0, 5).map((r) => `${r.kind === 'user' ? 'User' : 'Device'} ${r.name} from ${r.group} (${formatTimestamp(r.at)})`).join('; ')}. Only the gateways belong in these groups. A gateway enrolled by signing in as a user is removed too: enroll it again with a setup key.`}
          />
        )}
        {st.membership?.error && (
          <StatusLine ok={false} label="Couldn't Remove A Member Added Outside NetBird Control" detail={`${st.membership.error} It is tried again on the next read from NetBird.`} />
        )}
        {st.browser?.enabled && <BrowserGateway browser={st.browser} />}
        {(st.error || st.lastApply.error) && <StatusLine ok={false} label="Problem" detail={st.error || st.lastApply.error} />}
      </Panel>
    </OpsSection>
  );
}

function OpenedServers({ st }: { st: RemoteAccessStatus }) {
  const held = st.held || [];
  return (
    <OpsSection
      title={<>Opened Servers <SmallBadge variant="gray">{held.length}</SmallBadge></>}
      description="A server opens to its gateway when someone starts a session to it."
      testId="remote-health-opened"
    >
      <Panel className="py-1">
        {held.length === 0 ? (
          <p className="py-2.5 text-sm text-nb-gray-400">None right now.</p>
        ) : (
          <ul className="divide-y divide-nb-gray-900">
            {held.map((h) => (
              <li key={h.resourceId} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5 text-sm">
                <span className="min-w-0 break-words text-nb-gray-100">
                  {h.name}{h.name !== h.address && <span className="text-nb-gray-400"> ({h.address})</span>}
                  <span className="text-xs text-nb-gray-400"> - {h.network}</span>
                </span>
                {h.inUse
                  ? <SmallBadge variant="green">In Use</SmallBadge>
                  : <span className="text-xs text-nb-gray-400">Until {formatTimestamp(h.expiresAt)}</span>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </OpsSection>
  );
}

function CreatedStateCell({ item }: { item: CreatedResource }) {
  const state = createdState(item.state);
  return (
    <div className="flex flex-col items-start gap-1 max-w-[320px]">
      <SmallBadge variant={state.variant}>{state.label}</SmallBadge>
      {CREATED_REASON_STATES.includes(item.state) && item.reason && <span className="text-xs text-nb-gray-400 break-words">{item.reason}</span>}
    </div>
  );
}

const searchCreated: FilterFn<CreatedResource> = (row, _id, value) => {
  const q = String(value ?? '').trim().toLowerCase();
  if (!q) return true;
  const it = row.original;
  return [it.address, it.name, it.resourceName, createdState(it.state).label].some((v) => (v || '').toLowerCase().includes(q));
};

const CREATED_COLUMNS: ColumnDef<CreatedResource>[] = [
  {
    id: 'address',
    accessorFn: (r) => r.address,
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Address</DataTableHeader>,
    cell: ({ row }) => (
      <span className="font-mono text-[0.82rem] break-all text-nb-gray-100" title={row.original.resourceName || undefined}>{row.original.address}</span>
    ),
  },
  {
    id: 'name',
    accessorFn: (r) => (r.name || '').toLowerCase(),
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Name</DataTableHeader>,
    cell: ({ row }) => <span className="text-sm text-nb-gray-200 break-words">{row.original.name || '-'}</span>,
  },
  {
    id: 'added',
    accessorFn: (r) => r.createdAt || '',
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Added</DataTableHeader>,
    cell: ({ row }) => (
      <span className="text-sm text-nb-gray-400 whitespace-nowrap">{row.original.createdAt ? formatTimestamp(row.original.createdAt) : '-'}</span>
    ),
  },
  {
    id: 'state',
    accessorFn: (r) => createdState(r.state).label,
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>State</DataTableHeader>,
    cell: ({ row }) => <div className="pr-4"><CreatedStateCell item={row.original} /></div>,
  },
];

function CreatedCards({ table }: { table: Table<CreatedResource> }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: it }) => (
        <div key={it.id} className="min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3" data-testid="launch-server-card">
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0 font-mono text-[0.82rem] break-all text-nb-gray-100">{it.address}</span>
            <SmallBadge variant={createdState(it.state).variant}>{createdState(it.state).label}</SmallBadge>
          </div>
          {it.name && <div className="mt-1 text-sm text-nb-gray-200 break-words">{it.name}</div>}
          <div className="mt-1 text-xs text-nb-gray-400">Added {it.createdAt ? formatTimestamp(it.createdAt) : '-'}</div>
          {CREATED_REASON_STATES.includes(it.state) && it.reason && <div className="mt-1 text-xs text-nb-gray-400 break-words">{it.reason}</div>}
        </div>
      ))}
    </div>
  );
}

function LaunchServers({ q }: { q: UseQueryResult<CreatedResources> }) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const errorCallout = q.error
    ? <LoadErrorCallout error={q.error} noun="the servers added by launch links" onRetry={() => void q.refetch()} retrying={q.isFetching} testId="launch-servers" />
    : null;
  return (
    <section className="flex flex-col min-w-0" data-testid="remote-health-launch">
      <div className="p-default">
        <h2 className="text-base font-medium text-nb-gray-100 flex items-center gap-2">
          Servers Added By Launch Links {q.data && <SmallBadge variant="gray">{q.data.items.length}</SmallBadge>}
        </h2>
        {q.data?.finishedMore && <p className="text-sm text-nb-gray-400 mt-0.5">Only the latest 50 finished entries are shown.</p>}
      </div>
      {errorCallout}
      <DataTable
        uniqueKey="operations-launch-servers"
        text="Servers Added By Launch Links"
        data={q.data?.items}
        columns={CREATED_COLUMNS}
        isLoading={q.isPending && !q.error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        globalFilterFn={searchCreated}
        searchPlaceholder="Search address, name or state..."
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        noResultsTitle="No Matching Servers"
        noResultsDescription="Try a different search."
        mobileRows={(table) => <CreatedCards table={table} />}
        getStartedCard={q.error ? null : <p className="p-default py-6 text-sm text-nb-gray-400">None yet.</p>}
      >
        {() => <DataTableRefreshButton onClick={() => void q.refetch()} isRefreshing={q.isFetching} />}
      </DataTable>
    </section>
  );
}

export function RemoteAccessHealthView() {
  const cfgQ = useQuery({ queryKey: ['remote-access-config'], queryFn: remoteApi.config });
  const statusQ = useQuery({ queryKey: ['remote-access-status'], queryFn: remoteApi.status, refetchInterval: 30000 });
  const createdQ = useQuery({ queryKey: ['remote-access-created'], queryFn: remoteApi.createdResources, refetchInterval: 30000 });
  const cfg = cfgQ.data;
  const st = statusQ.data;
  if (cfgQ.isPending || statusQ.isPending) {
    return <div className="flex justify-center py-16"><Loader2 size={22} className="animate-spin text-nb-gray-400" /></div>;
  }
  if (!cfg || !st) {
    const failed = statusQ.error ? statusQ : cfgQ;
    return (
      <LoadErrorCallout
        error={failed.error}
        noun="the Remote Access status"
        onRetry={() => { void cfgQ.refetch(); void statusQ.refetch(); }}
        retrying={cfgQ.isFetching || statusQ.isFetching}
        testId="remote-health"
        className="p-default pb-8"
      />
    );
  }
  const summary = gatewaysSummary(st);
  const browser = st.browser;
  const launchInUse = (createdQ.data?.items || []).filter((i) => IN_USE_STATES.includes(i.state)).length;
  return (
    <div className="flex flex-col gap-8 pb-8">
      <div className="p-default flex flex-col gap-8">
        <TileGrid>
          <HealthTile label="Remote Access" value={cfg.enabled ? 'On' : 'Off'} />
          <HealthTile label="Gateways" value={summary.ok ? 'Online' : summary.label} warn={!summary.ok} />
          <HealthTile label="Active Sessions" value={String(st.activeSessions)} sub="RDP and SSH" />
          <HealthTile
            label="Remote Browsers"
            value={browser?.enabled ? String(browser.sessions.total) : 'Off'}
            sub={browser?.enabled ? `open of ${browser.maxSessions}${browser.sessions.detached ? `, ${browser.sessions.detached} disconnected` : ''}` : undefined}
          />
          <HealthTile label="Launch Link Servers" value={String(launchInUse)} sub="in use now" />
        </TileGrid>
        <Gateways st={st} cfg={cfg} />
        <OpenedServers st={st} />
      </div>
      <LaunchServers q={createdQ} />
    </div>
  );
}
