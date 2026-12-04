import { useMemo, useState } from 'react';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { CloudStatusPanel } from '@/components/operations/CloudStatusPanel';
import { HealthTile, OpsSection, TileGrid } from '@/components/operations/OpsParts';
import { LoadErrorCallout } from '@/components/ui/LoadErrorCallout';
import { formatTimestamp } from '@/lib/logfmt';
import { useIngestionHealth, useSystemHealth } from '@/lib/queries';
import {
  fmtBytes, fmtCount, fmtUptime, ingestionValue, JOB_STATE_LABELS, jobMatches, jobRows, type JobRow, type JobState,
} from '@/lib/systemHealth';
import type { SystemHealth } from '@/lib/types';

const JOB_STATE_VARIANT: Record<JobState, 'red' | 'green' | 'gray'> = { error: 'red', ok: 'green', waiting: 'gray' };
const JOB_STATE_RANK: Record<JobState, number> = { error: 0, waiting: 1, ok: 2 };

const searchJobs: FilterFn<JobRow> = (row, _id, value) => jobMatches(row.original, String(value ?? ''));

function JobStateBadge({ state }: { state: JobState }) {
  return <SmallBadge variant={JOB_STATE_VARIANT[state]}>{JOB_STATE_LABELS[state]}</SmallBadge>;
}

function TimeCell({ value }: { value: string | null }) {
  return <span className="text-sm text-nb-gray-400 whitespace-nowrap">{value ? formatTimestamp(value) : '-'}</span>;
}

const JOB_COLUMNS: ColumnDef<JobRow>[] = [
  {
    id: 'job',
    accessorFn: (r) => r.label.toLowerCase(),
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Job</DataTableHeader>,
    cell: ({ row }) => (
      <div className="min-w-[220px] max-w-[420px] py-1">
        <div className="text-sm font-medium text-nb-gray-100">{row.original.label}</div>
        {row.original.description && <div className="mt-0.5 text-xs leading-snug text-nb-gray-400">{row.original.description}</div>}
      </div>
    ),
  },
  {
    id: 'status',
    accessorFn: (r) => JOB_STATE_RANK[r.state],
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>Status</DataTableHeader>,
    cell: ({ row }) => (
      <div className="flex flex-col items-start gap-1">
        <JobStateBadge state={row.original.state} />
        {row.original.lastError && (
          <span className="max-w-[260px] truncate text-xs text-red-600 dark:text-red-400" title={row.original.lastError}>{row.original.lastError}</span>
        )}
      </div>
    ),
  },
  {
    id: 'lastRun',
    accessorFn: (r) => r.lastRunAt || '',
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Last Run</DataTableHeader>,
    cell: ({ row }) => <TimeCell value={row.original.lastRunAt} />,
  },
  {
    id: 'lastSuccess',
    accessorFn: (r) => r.lastOkAt || '',
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Last Success</DataTableHeader>,
    cell: ({ row }) => <TimeCell value={row.original.lastOkAt} />,
  },
  {
    id: 'duration',
    accessorFn: (r) => r.lastMs,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>Duration</DataTableHeader>,
    cell: ({ row }) => <span className="text-sm text-nb-gray-400 tabular-nums">{row.original.lastMs}ms</span>,
  },
  {
    id: 'runs',
    accessorFn: (r) => r.runs,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>Runs</DataTableHeader>,
    cell: ({ row }) => <span className="text-sm text-nb-gray-400 tabular-nums">{fmtCount(row.original.runs)}</span>,
  },
  {
    id: 'failures',
    accessorFn: (r) => r.failures,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>Failures</DataTableHeader>,
    cell: ({ row }) => (
      <span className={cn('text-sm tabular-nums pr-4', row.original.failures ? 'text-red-600 dark:text-red-400' : 'text-nb-gray-400')}>{row.original.failures}</span>
    ),
  },
];

function JobCards({ table }: { table: Table<JobRow> }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: j }) => (
        <div key={j.key} className="min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3" data-testid="health-job-card">
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0 text-sm font-medium text-nb-gray-100">{j.label}</span>
            <JobStateBadge state={j.state} />
          </div>
          {j.description && <div className="mt-1 text-xs leading-snug text-nb-gray-400">{j.description}</div>}
          {j.lastError && <div className="mt-1 text-xs text-red-600 dark:text-red-400 break-words">{j.lastError}</div>}
          <div className="mt-2 text-xs text-nb-gray-400">
            {j.lastRunAt ? `Last run ${formatTimestamp(j.lastRunAt)}` : 'Not run yet'} · {fmtCount(j.runs)} runs · {j.failures} failures
          </div>
        </div>
      ))}
    </div>
  );
}

function JobsTable({ data, isFetching, onRefresh }: { data: SystemHealth | undefined; isFetching: boolean; onRefresh: () => void }) {
  const rows = useMemo(() => (data ? jobRows(data.schedulers) : undefined), [data]);
  const [sorting, setSorting] = useState<SortingState>([]);
  return (
    <DataTable
      uniqueKey="operations-health-jobs"
      text="Background Jobs"
      data={rows}
      columns={JOB_COLUMNS}
      isLoading={!data}
      inset={false}
      sorting={sorting}
      setSorting={setSorting}
      initialPageSize={50}
      keepFiltersInLocalStorage={false}
      globalFilterFn={searchJobs}
      searchPlaceholder="Search jobs or errors..."
      paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
      noResultsTitle="No Matching Jobs"
      noResultsDescription="Try a different search."
      mobileRows={(table) => <JobCards table={table} />}
    >
      {() => <DataTableRefreshButton onClick={onRefresh} isRefreshing={isFetching} />}
    </DataTable>
  );
}

function IngestionTile() {
  const { data, isLoading, isError } = useIngestionHealth();
  if (isLoading) return <HealthTile label="Event Ingestion" value="Checking..." />;
  if (isError || !data) return <HealthTile label="Event Ingestion" warn value="Unavailable" sub="Could not read the ingestion status" />;
  const { value, warn } = ingestionValue(data);
  const sub = [
    data.webhook.lastDeliveryAt ? `last delivery ${formatTimestamp(data.webhook.lastDeliveryAt)}` : 'no delivery yet',
    data.lastEventAt ? `last event ${formatTimestamp(data.lastEventAt)}` : '',
  ].filter(Boolean).join(' · ');
  return <HealthTile label="Event Ingestion" value={value} warn={warn} sub={sub} />;
}

function TelegramTile({ tg }: { tg: SystemHealth['integrations']['telegram'] }) {
  if (!tg.enabled || !tg.hasToken) return <HealthTile label="Telegram" value="Off" />;
  const q = tg.queue;
  const value = q.paused ? 'Rate Limited' : q.queued > 0 ? `${q.queued} Queued` : 'Enabled';
  const bits = [
    `${fmtCount(q.sent)} sent`,
    q.queued > 0 ? `${q.queued} in queue` : '',
    q.retries ? `${q.retries} retries` : '',
    q.failed ? `${q.failed} failed` : '',
  ].filter(Boolean).join(' · ');
  return (
    <HealthTile
      label="Telegram"
      value={value}
      warn={q.paused || q.failed > 0}
      sub={(
        <>
          {bits} <span className="text-nb-gray-500">(since restart)</span>
          {q.paused && q.pausedUntil && <span className="block">paused until {formatTimestamp(q.pausedUntil)} - retrying</span>}
          {q.lastError && q.lastErrorAt && (
            <span className="block truncate text-red-600 dark:text-red-400" title={q.lastError}>last error {formatTimestamp(q.lastErrorAt)}: {q.lastError}</span>
          )}
        </>
      )}
    />
  );
}

function Overview({ data }: { data: SystemHealth }) {
  const failing = Object.values(data.schedulers).filter((s) => s.lastError).length;
  const total = Object.keys(data.schedulers).length;
  const nb = data.integrations.netbird;
  const leader = data.leader;
  return (
    <TileGrid>
      <HealthTile label="Uptime" value={fmtUptime(data.uptimeSec)} sub={`v${data.version || '?'} · Node ${data.node}`} />
      {leader && !leader.ready ? (
        <HealthTile
          label="Schedulers"
          warn
          value={leader.role === 'leader' ? 'Starting' : 'Standby'}
          sub={leader.role === 'leader' ? 'Recovering before the jobs start' : 'Background jobs run on another instance'}
        />
      ) : (
        <HealthTile label="Schedulers" value={failing ? `${failing} Failing` : 'All Running'} warn={failing > 0} sub={`${total} tracked jobs`} />
      )}
      <HealthTile
        label="NetBird API"
        warn={!nb.configured || !nb.lastOkAt}
        value={!nb.configured ? 'Not Configured' : nb.lastOkAt ? 'Connected' : 'No Contact Yet'}
        sub={nb.lastOkAt ? `last OK ${formatTimestamp(nb.lastOkAt)}${nb.readonly ? ' · read-only' : ''}` : nb.readonly ? 'read-only' : undefined}
      />
      <IngestionTile />
      <HealthTile
        label="Open Exposure"
        value={`${data.activeGrants + data.bypassedPeers}`}
        sub={`${data.activeGrants} active grants · ${data.bypassedPeers} bypassed devices · ${data.pendingRequests} pending requests`}
      />
    </TileGrid>
  );
}

function Database({ data }: { data: SystemHealth }) {
  const { db, retention } = data;
  const oldest = (at: string | null) => (at ? ` · oldest ${formatTimestamp(at)}` : '');
  return (
    <OpsSection title="Database" testId="health-database">
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-4 gap-3">
        <HealthTile label="Traffic Events" value={`~${fmtCount(db.events.rows)}`} sub={`${fmtBytes(db.events.bytes)}${oldest(db.events.oldest)}`} />
        <HealthTile label="NetBird Events" value={`~${fmtCount(db.adminEvents.rows)}`} sub={`${fmtBytes(db.adminEvents.bytes)}${oldest(db.adminEvents.oldest)}`} />
        <HealthTile label="App Audit" value={`~${fmtCount(db.audit.rows)}`} sub={fmtBytes(db.audit.bytes)} />
        <HealthTile label="IP History" value={`~${fmtCount(db.ipAssignments.rows)}`} sub={fmtBytes(db.ipAssignments.bytes)} />
      </div>
      <p className="text-xs text-nb-gray-400">
        Retention: {retention.days ? `events older than ${retention.days} days are purged daily` : 'disabled - events are kept forever'}
        {retention.last && !retention.last.error
          && ` · last purge ${formatTimestamp(retention.last.at)} (${(retention.last.events || 0) + (retention.last.adminEvents || 0)} rows)`}
        {retention.last?.error && <span className="text-red-600 dark:text-red-400"> · last purge FAILED: {retention.last.error}</span>}
        {' '}· Configure in Settings › Data Retention.
      </p>
    </OpsSection>
  );
}

function Integrations({ data }: { data: SystemHealth }) {
  const ra = data.integrations.remoteAccess;
  return (
    <OpsSection title="Integrations" testId="health-integrations">
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <HealthTile
          label="Authentication"
          warn={!data.authEnabled}
          value={data.authEnabled ? 'SSO Enabled' : 'OPEN MODE'}
          sub={data.authEnabled ? 'Azure AD / OIDC' : 'everyone is admin - configure OIDC!'}
        />
        <TelegramTile tg={data.integrations.telegram} />
        <HealthTile label="Email (SMTP)" value={data.integrations.smtp.enabled ? 'Enabled' : 'Off'} />
        {ra && (
          <HealthTile
            label="Remote Access"
            value={ra.enabled ? 'Enabled' : 'Off'}
            sub={ra.enabled ? `${ra.activeSessions} active session(s)` : undefined}
          />
        )}
        <HealthTile label="Scheduled Bypass Expiries" value={String(data.scheduledBypasses)} sub="devices with a timed bypass" />
      </div>
    </OpsSection>
  );
}

export function SystemHealthView() {
  const { data, isFetching, error, refetch } = useSystemHealth();
  const retry = () => void refetch();
  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the system health" onRetry={retry} retrying={isFetching} testId="system-health" className="p-default" />
    : null;
  if (error && !data) return <div className="pb-8">{errorCallout}</div>;
  return (
    <div className="flex flex-col gap-8 pb-8">
      {errorCallout}
      {data && <div className="p-default"><Overview data={data} /></div>}
      <div className="p-default empty:hidden"><CloudStatusPanel /></div>
      <section className="flex flex-col min-w-0" data-testid="health-jobs">
        <h2 className="p-default text-base font-medium text-nb-gray-100">Background Jobs</h2>
        <JobsTable data={data} isFetching={isFetching} onRefresh={retry} />
      </section>
      {data && (
        <div className="p-default flex flex-col gap-8">
          <Database data={data} />
          <Integrations data={data} />
        </div>
      )}
    </div>
  );
}
