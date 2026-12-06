import { type ReactNode, useCallback, useMemo, useState } from 'react';
import type { ColumnDef, ColumnFiltersState, OnChangeFn, SortingState } from '@tanstack/react-table';
import { ArrowRight, ChevronDown, ChevronRight, Share2, UserIcon } from 'lucide-react';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import DataTableResetFilterButton from '@nb/components/table/DataTableResetFilterButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import { TableFilterChips, type TableFilterDef, TableFiltersButton } from '@nb/components/table/TableFilters';
import { cn } from '@nb/utils/helpers';
import { TrafficEventsBytesCell } from '@nb/cloud/traffic-events/table/TrafficEventsBytesCell';
import { TrafficEventsMachineCell } from '@nb/cloud/traffic-events/table/TrafficEventsMachineCell';
import { TrafficEventsPairTable } from '@nb/cloud/traffic-events/TrafficEventsTable';
import { hiddenFilterColumns } from '@/components/proxy/ProxyLogsFilters';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { formatTimestamp, getPortServiceName } from '@/lib/logfmt';
import { type LogParams, useLogs } from '@/lib/queries';
import {
  errorStatus,
  flowsFromEvents,
  nextPairLimit,
  PAIR_EXPANSION_START,
  pairExpansionFooter,
  pairExpansionParams,
  pairOfSummaryRow,
  summaryPorts,
  summaryTrafficRow,
  TRAFFIC_FILTER,
  type TrafficPair,
  type TrafficRow,
} from '@/lib/trafficEvents';
import type { LogEvent, LogsResponse, TrafficSummaryRow, UserRef } from '@/lib/types';

export type SummaryTableRow = TrafficRow & { summary: TrafficSummaryRow };

function PortBadges({ r }: { r: TrafficSummaryRow }) {
  const { protocols, ports, more } = summaryPorts(r);
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {protocols.map((p) => (
        <Badge key={p} variant="gray" className="tracking-wider font-medium uppercase"><Share2 size={12} />{p}</Badge>
      ))}
      {ports.map((p) => {
        const service = getPortServiceName(p);
        return (
          <span key={p} className="inline-flex items-baseline gap-1">
            <Badge variant="gray" className="tracking-wider font-medium">{p}</Badge>
            {service && <span className="text-[0.6rem] leading-none text-netbird">{service}</span>}
          </span>
        );
      })}
      {more > 0 && <span className="text-[0.72rem] text-nb-gray-400">+{more}</span>}
    </div>
  );
}

function UserLine({ row }: { row: TrafficRow }) {
  if (!row.user.id) return null;
  return (
    <div className="mt-1 ml-[46px] flex items-center gap-1.5 text-[0.72rem] text-nb-gray-400 truncate">
      <UserIcon size={11} className="shrink-0" /> {row.user.name}
    </div>
  );
}

const summaryColumns: ColumnDef<SummaryTableRow>[] = [
  {
    id: TRAFFIC_FILTER.source,
    accessorFn: (r) => r.source.name,
    header: ({ column }) => <DataTableHeader column={column}>Source</DataTableHeader>,
    cell: ({ row }) => (
      <div className="flex items-center gap-1.5 min-w-0">
        <ChevronRight size={16} className="group-data-[accordion=opened]/accordion:hidden text-nb-gray-400 shrink-0" />
        <ChevronDown size={16} className="group-data-[accordion=closed]/accordion:hidden text-netbird shrink-0" />
        <div className="min-w-0">
          <TrafficEventsMachineCell event={row.original} isSource={true} />
          <UserLine row={row.original} />
        </div>
      </div>
    ),
  },
  {
    id: TRAFFIC_FILTER.destination,
    accessorFn: (r) => r.destination.name,
    header: ({ column }) => <DataTableHeader column={column}>Destination</DataTableHeader>,
    cell: ({ row }) => <TrafficEventsMachineCell event={row.original} isSource={false} />,
  },
  {
    id: 'connections',
    accessorFn: (r) => r.summary.connections,
    header: ({ column }) => <DataTableHeader column={column}>Connections</DataTableHeader>,
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        <span className="text-sm font-medium text-nb-gray-100 tabular-nums">{row.original.summary.connections.toLocaleString()}</span>
        <span className="ml-1 text-[0.72rem] text-nb-gray-400">({row.original.summary.eventCount.toLocaleString()} events)</span>
      </span>
    ),
  },
  {
    id: 'tx',
    accessorFn: (r) => r.tx_bytes,
    header: ({ column }) => <DataTableHeader column={column}>Traffic</DataTableHeader>,
    cell: ({ row }) => <TrafficEventsBytesCell event={row.original} />,
  },
  {
    id: 'ports',
    accessorFn: (r) => r.summary.ports.join(','),
    enableSorting: false,
    header: ({ column }) => <DataTableHeader column={column} sorting={false}>Protocol & Ports</DataTableHeader>,
    cell: ({ row }) => <PortBadges r={row.original.summary} />,
  },
  {
    id: 'lastSeen',
    accessorFn: (r) => r.summary.lastSeen,
    header: ({ column }) => <DataTableHeader column={column}>Last Activity</DataTableHeader>,
    cell: ({ row }) => (
      <div className="whitespace-nowrap">
        <div className="text-[0.82rem] text-nb-gray-200">{formatTimestamp(row.original.summary.lastSeen)}</div>
        <div className="text-[0.7rem] text-nb-gray-400">since {formatTimestamp(row.original.summary.firstSeen)}</div>
      </div>
    ),
  },
  ...hiddenFilterColumns<SummaryTableRow>([TRAFFIC_FILTER.user, TRAFFIC_FILTER.protocol, TRAFFIC_FILTER.pair]),
];

const HIDDEN_COLUMNS = { [TRAFFIC_FILTER.user]: false, [TRAFFIC_FILTER.protocol]: false, [TRAFFIC_FILTER.pair]: false };

export function summaryTableRows(rows: TrafficSummaryRow[], users: Record<string, UserRef>): SummaryTableRow[] {
  return rows.map((r) => ({ ...summaryTrafficRow(r, users), summary: r }));
}

type PairQuery = ReturnType<typeof useLogs>;

function PairEvents({ pair, q, data, limit, onLoadMore, onDrill, onViewRaw }: {
  pair: TrafficPair;
  q: PairQuery;
  data: LogsResponse | undefined;
  limit: number;
  onLoadMore: () => void;
  onDrill: (pair: TrafficPair) => void;
  onViewRaw: (r: LogEvent) => void;
}) {
  const flows = useMemo(() => flowsFromEvents(data?.events || [], data?.users || {}), [data]);
  const refused = errorStatus(q.error) === 403;
  const shown = refused ? [] : flows;
  const footer = pairExpansionFooter(shown.length, data?.total || 0, limit);
  const errorBox = q.isError ? (
    <LoadErrorCallout
      error={q.error}
      noun="connections"
      onRetry={() => { q.refetch(); }}
      retrying={q.isFetching}
      testId="pair"
      className="px-4 py-3"
    />
  ) : null;

  let body: ReactNode;
  if (!data && !q.isError) body = <div className="px-6 py-4 text-sm text-nb-gray-400">Loading connections…</div>;
  else if (!shown.length && !errorBox) body = <div className="px-6 py-4 text-sm text-nb-gray-400">No connections found for this pair under the current filters.</div>;
  else body = <>{errorBox}{shown.length > 0 && <TrafficEventsPairTable flows={shown} onViewRaw={onViewRaw} />}</>;

  return (
    <div className="bg-nb-gray-960 py-2" onClick={(e) => e.stopPropagation()} data-pair-events>
      {body}
      {!refused && (
        <div className="px-6 pt-3 pb-2 flex flex-wrap items-center gap-3">
          {!!shown.length && <span className="text-[0.72rem] text-nb-gray-400" data-pair-count>{footer.text}</span>}
          {footer.loadMore && (
            <Button variant="secondary" size="xs" onClick={onLoadMore} disabled={q.isFetching} data-testid="pair-load-more">
              {q.isFetching ? 'Loading…' : 'Load More'}
            </Button>
          )}
          <Button variant="secondary" size="xs" onClick={() => onDrill(pair)} data-testid="pair-view-details">
            View Full Details <ArrowRight size={13} />
          </Button>
        </div>
      )}
    </div>
  );
}

function SummaryCards({ rows, openId, onToggle, renderPair }: {
  rows: SummaryTableRow[];
  openId: string | null;
  onToggle: (id: string) => void;
  renderPair: (row: SummaryTableRow) => ReactNode;
}) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {rows.map((r) => {
        const isOpen = openId === r.id;
        return (
          <div key={r.id} className="rounded-lg border border-nb-gray-900 bg-nb-gray-940" data-summary-card>
            <div
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onClick={() => onToggle(r.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(r.id); } }}
              className="p-3 cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <ChevronRight size={15} className={cn('shrink-0 transition-transform', isOpen ? 'rotate-90 text-netbird' : 'text-nb-gray-400')} />
                <span className="min-w-0 flex-1 flex items-center gap-1.5 text-sm text-nb-gray-100">
                  <span className="truncate">{r.source.name}</span>
                  <ArrowRight size={13} className="shrink-0 text-nb-gray-400" />
                  <span className="truncate">{r.destination.name}</span>
                </span>
              </div>
              {r.user.id && (
                <div className="mt-1 ml-6 flex items-center gap-1.5 text-[0.72rem] text-nb-gray-400 truncate">
                  <UserIcon size={11} className="shrink-0" /> {r.user.name}
                </div>
              )}
              <div className="mt-2 flex items-center justify-between gap-3 text-[0.78rem] text-nb-gray-400">
                <span>{r.summary.connections.toLocaleString()} connections</span>
                <TrafficEventsBytesCell event={r} />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-3">
                <PortBadges r={r.summary} />
                <span className="shrink-0 text-[0.72rem] text-nb-gray-400 whitespace-nowrap">{formatTimestamp(r.summary.lastSeen)}</span>
              </div>
            </div>
            {isOpen && (
              <div className="border-t border-nb-gray-900">
                {renderPair(r)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function useOpenPair(rows: SummaryTableRow[], base: LogParams, signature: string) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAIR_EXPANSION_START);
  const [kept, setKept] = useState<LogsResponse>();
  const select = useCallback((id: string | null) => {
    setOpenId(id);
    setLimit(PAIR_EXPANSION_START);
    setKept(undefined);
  }, []);

  const [seenSignature, setSeenSignature] = useState(signature);
  if (seenSignature !== signature) {
    setSeenSignature(signature);
    select(null);
  }

  const openRow = rows.find((r) => r.id === openId);
  const q = useLogs(openRow ? pairExpansionParams(base, pairOfSummaryRow(openRow.summary), limit) : base, !!openRow);
  const fresh = q.isPlaceholderData ? undefined : q.data;
  if (fresh && fresh !== kept) setKept(fresh);
  const data = fresh ?? kept;
  const loadMore = useCallback(() => setLimit(nextPairLimit), []);

  return { openId, select, q, data, limit, loadMore };
}

type Props = {
  rows: SummaryTableRow[];
  base: LogParams;
  isLoading: boolean;
  hasFilters: boolean;
  perPage: number;
  onPerPage: (n: number) => void;
  search: string;
  onSearch: (value: string) => void;
  searchPlaceholder: string;
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;
  columnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: (filters: ColumnFiltersState) => void;
  menuFilters?: TableFilterDef[];
  chipFilters?: TableFilterDef[];
  onDrill: (pair: TrafficPair) => void;
  onViewRaw: (r: LogEvent) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onResetFilters: () => void;
  resetActive: boolean;
  toolbarStart?: ReactNode;
  toolbarEnd?: ReactNode;
  aboveRows?: ReactNode;
  getStartedCard: ReactNode;
  pager: ReactNode;
};

export function TrafficSummaryTable({
  rows, base, isLoading, hasFilters, perPage, onPerPage, search, onSearch, searchPlaceholder, sorting, onSortingChange,
  columnFilters = [], onColumnFiltersChange, menuFilters, chipFilters, onDrill, onViewRaw, onRefresh, isRefreshing,
  onResetFilters, resetActive, toolbarStart, toolbarEnd, aboveRows, getStartedCard, pager,
}: Props) {
  const { openId, select, q, data, limit, loadMore } = useOpenPair(rows, base, JSON.stringify([base, sorting, perPage]));
  const togglePair = (id: string) => select(openId === id ? null : id);
  const renderPair = (r: SummaryTableRow) => (
    <PairEvents
      pair={pairOfSummaryRow(r.summary)}
      q={q}
      data={data}
      limit={limit}
      onLoadMore={loadMore}
      onDrill={onDrill}
      onViewRaw={onViewRaw}
    />
  );
  return (
    <>
      <DataTable
        data={rows}
        className="!block"
        isLoading={isLoading}
        inset={false}
        text="Pairs"
        columns={summaryColumns}
        sorting={sorting}
        setSorting={onSortingChange as never}
        manualSorting={true}
        manualPagination={true}
        pagination={{ pageIndex: 0, pageSize: perPage }}
        onPaginationChange={(p) => onPerPage(p.pageSize)}
        keepStateInLocalStorage={false}
        keepFiltersInLocalStorage={false}
        paginationPaddingClassName="hidden"
        manualFiltering={true}
        globalFilter={search}
        onGlobalFilterChange={onSearch}
        debounceSearch={false}
        manualColumnFiltering={true}
        columnFilters={columnFilters}
        onColumnFiltersChange={onColumnFiltersChange}
        hasServerSideFilters={hasFilters}
        showResetFilterButton={false}
        useRowId={true}
        rowClassName="data-[accordion=opened]:!border-b-transparent"
        columnVisibility={HIDDEN_COLUMNS}
        aboveTable={(table) => (
          <>
            {chipFilters && <TableFilterChips table={table} filters={chipFilters} />}
            {aboveRows}
          </>
        )}
        renderExpandedRow={renderPair}
        expandedRowIds={openId ? [openId] : []}
        onExpandedRowIdsChange={(ids) => select(ids.find((id) => id !== openId) ?? null)}
        mobileRows={() => (
          <SummaryCards rows={rows} openId={openId} onToggle={togglePair} renderPair={renderPair} />
        )}
        searchPlaceholder={searchPlaceholder}
        getStartedCard={getStartedCard}
      >
        {(table) => (
          <>
            {toolbarStart}
            {menuFilters && <TableFiltersButton table={table} filters={menuFilters} />}
            {toolbarEnd}
            <DataTableRowsPerPage table={table} />
            <DataTableRefreshButton onClick={onRefresh} isRefreshing={isRefreshing} />
            <DataTableResetFilterButton table={table} hasServerSideFilters={resetActive} onClick={onResetFilters} />
          </>
        )}
      </DataTable>
      {pager}
    </>
  );
}
