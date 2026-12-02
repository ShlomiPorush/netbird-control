import { useMemo, useState, type ReactNode } from 'react';
import type { ColumnDef, ColumnFiltersState, SortingState, Table } from '@tanstack/react-table';
import { ArrowDown, ArrowRight, ArrowUp, ChevronDown, ChevronRight, Globe } from 'lucide-react';
import Button from '@nb/components/Button';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import DataTableResetFilterButton from '@nb/components/table/DataTableResetFilterButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import { TableFilterChips, type TableFilterDef, TableFiltersButton } from '@nb/components/table/TableFilters';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import ReverseProxyIcon from '@nb/assets/icons/ReverseProxyIcon';
import { getAvatarStyle } from '@nb/utils/avatar';
import { generateColorFromUser } from '@nb/utils/helpers';
import { type EventColumnContext, makeEventsColumns } from '@nb/modules/reverse-proxy/events/ReverseProxyEventsTable';
import ReverseProxyEventExpandedRow from '@nb/modules/reverse-proxy/events/ReverseProxyEventExpandedRow';
import { FirstPageOnChange, HIDDEN_PAIR_COLUMNS, hiddenFilterColumns, SyncPageSize } from '@/components/proxy/ProxyLogsFilters';
import { formatBytes, formatTimestamp } from '@/lib/logfmt';
import { LOG_FILTER, nextPairLimit, PAIR_EXPANSION_LIMIT, pairLogFilters } from '@/lib/proxyPages';
import { type ProxyLogFilters, useProxyAccessLogs } from '@/lib/queries';
import type { ProxyAccessLog, ProxyLogsSummaryRow } from '@/lib/types';

export type SummaryRow = ProxyLogsSummaryRow & { id: string };

function UserAvatar({ name, id }: { name: string; id: string }) {
  const style = getAvatarStyle(generateColorFromUser({ id: id || name, name, email: '' }));
  return (
    <div className="initials-avatar w-7 h-7 rounded-full flex items-center justify-center text-nb-gray-100 uppercase text-xs font-medium bg-nb-gray-900 shrink-0" style={style}>
      {name.charAt(0) || '?'}
    </div>
  );
}

const summaryColumns: ColumnDef<SummaryRow>[] = [
  {
    id: 'service_name',
    accessorFn: (r) => r.serviceName.toLowerCase(),
    header: ({ column }) => <DataTableHeader column={column}>Service</DataTableHeader>,
    cell: ({ row }) => (
      <div className="flex items-center gap-2.5 min-w-0 py-2">
        <ChevronRight size={18} className="group-data-[accordion=opened]/accordion:hidden text-nb-gray-400 shrink-0" />
        <ChevronDown size={18} className="group-data-[accordion=closed]/accordion:hidden text-nb-gray-400 shrink-0" />
        <span className="h-8 w-8 rounded-md bg-nb-gray-900 flex items-center justify-center shrink-0"><Globe size={14} className="text-nb-gray-400" /></span>
        <span className="text-sm font-medium text-nb-gray-100 truncate max-w-[240px]" title={row.original.serviceName}>{row.original.serviceName}</span>
      </div>
    ),
  },
  {
    id: LOG_FILTER.user,
    accessorFn: (r) => (r.userName || r.userId ? (r.userName || r.userId).toLowerCase() : '￿'),
    header: ({ column }) => <DataTableHeader column={column}>User</DataTableHeader>,
    cell: ({ row }) => {
      const r = row.original;
      if (!r.userId && !r.userName) return <span className="text-nb-gray-500 text-sm">Anonymous</span>;
      const name = r.userName || r.userId;
      return (
        <div className="flex items-center gap-2 min-w-0">
          <UserAvatar name={name} id={r.userId} />
          <span className="text-sm text-nb-gray-200 truncate max-w-[180px]">{name}</span>
        </div>
      );
    },
  },
  {
    id: 'requests',
    accessorFn: (r) => r.requests,
    header: ({ column }) => <DataTableHeader column={column}>Requests</DataTableHeader>,
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        <span className="text-sm font-semibold text-nb-gray-100">{row.original.requests}</span>{' '}
        <span className="text-[0.74rem] text-nb-gray-500">
          (<span className="text-green-600 dark:text-green-500">{row.original.success} OK</span>
          {row.original.failed > 0 && <> · <span className="text-red-500">{row.original.failed} Failed</span></>})
        </span>
      </span>
    ),
  },
  {
    id: 'down',
    accessorFn: (r) => r.bytesDownload,
    header: ({ column }) => <DataTableHeader column={column}>Downloaded</DataTableHeader>,
    cell: ({ row }) => <span className="inline-flex items-center gap-1 text-[0.8rem] text-nb-gray-300 whitespace-nowrap"><ArrowDown size={13} className="text-sky-400" /> {formatBytes(row.original.bytesDownload)}</span>,
  },
  {
    id: 'up',
    accessorFn: (r) => r.bytesUpload,
    header: ({ column }) => <DataTableHeader column={column}>Uploaded</DataTableHeader>,
    cell: ({ row }) => <span className="inline-flex items-center gap-1 text-[0.8rem] text-nb-gray-300 whitespace-nowrap"><ArrowUp size={13} className="text-netbird" /> {formatBytes(row.original.bytesUpload)}</span>,
  },
  {
    id: 'lastSeen',
    accessorFn: (r) => r.lastSeen,
    header: ({ column }) => <DataTableHeader column={column}>Last Seen</DataTableHeader>,
    cell: ({ row }) => (
      <div className="whitespace-nowrap">
        <div className="text-[0.82rem] text-nb-gray-200">{formatTimestamp(row.original.lastSeen)}</div>
        <div className="text-[0.7rem] text-nb-gray-500">Since {formatTimestamp(row.original.firstSeen)}</div>
      </div>
    ),
  },
  ...hiddenFilterColumns<SummaryRow>([LOG_FILTER.status, LOG_FILTER.method, LOG_FILTER.location, LOG_FILTER.service, LOG_FILTER.anonymous]),
];

function SummaryCards({ table, onDrill }: { table: Table<SummaryRow>; onDrill: (r: SummaryRow) => void }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: r }) => (
        <button
          type="button"
          key={r.id}
          onClick={() => onDrill(r)}
          data-summary-card
          className="min-w-0 text-left rounded-lg border border-nb-gray-900 bg-nb-gray-940 active:bg-nb-gray-930 p-3 transition-colors"
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="min-w-0 truncate text-sm font-medium text-nb-gray-100">{r.serviceName}</span>
            <span className="text-sm font-semibold text-nb-gray-100 shrink-0">{r.requests}</span>
          </div>
          <div className="mt-1 text-[0.8rem] text-nb-gray-500 truncate">{r.userName || r.userId || 'Anonymous'}</div>
          <div className="mt-1.5 flex items-center gap-3 flex-wrap text-[0.78rem] text-nb-gray-500">
            <span className="text-green-600 dark:text-green-500">{r.success} OK</span>
            {r.failed > 0 && <span className="text-red-500">{r.failed} Failed</span>}
            <span className="inline-flex items-center gap-1"><ArrowDown size={12} className="text-sky-400" /> {formatBytes(r.bytesDownload)}</span>
            <span className="inline-flex items-center gap-1"><ArrowUp size={12} className="text-netbird" /> {formatBytes(r.bytesUpload)}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

function ProxyPairRequests({ row, search, filters, columnContext, onDrill, onViewRaw }: {
  row: SummaryRow;
  search: string;
  filters: ProxyLogFilters;
  columnContext: EventColumnContext;
  onDrill: () => void;
  onViewRaw: (event: ProxyAccessLog) => void;
}) {
  const [limit, setLimit] = useState(5);
  const pairFilters = useMemo(() => pairLogFilters(filters, row), [filters, row]);
  const q = useProxyAccessLogs(1, limit, search, pairFilters);
  const logs = q.data?.logs || [];
  const total = q.data?.total || 0;
  const columns = useMemo(() => makeEventsColumns(columnContext), [columnContext]);
  const [sorting, setSorting] = useState<SortingState>([{ id: 'timestamp', desc: true }]);

  if (q.isPending) return <div className="px-6 py-4 text-sm text-nb-gray-500">Loading requests…</div>;
  if (!logs.length) return <div className="px-6 py-4 text-sm text-nb-gray-500">No requests found for this pair under the current filters.</div>;

  const atLimit = limit >= PAIR_EXPANSION_LIMIT;
  return (
    <div className="bg-nb-gray-960 py-2" onClick={(e) => e.stopPropagation()} data-pair-requests>
      <DataTable
        uniqueKey={`pair-${row.id}`}
        useRowId={true}
        keepStateInLocalStorage={false}
        keepFiltersInLocalStorage={false}
        minimal={true}
        showSearchAndFilters={false}
        inset={true}
        tableClassName="mt-0"
        tableCellClassName="py-1 px-2"
        text="Requests"
        columns={columns}
        data={logs}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={PAIR_EXPANSION_LIMIT}
        paginationPaddingClassName="hidden"
        columnVisibility={{ [LOG_FILTER.status]: false, ...HIDDEN_PAIR_COLUMNS }}
        renderExpandedRow={(event) => <ReverseProxyEventExpandedRow event={event} onViewRaw={onViewRaw} />}
      />
      <div className="px-6 pt-3 pb-2 flex flex-wrap items-center gap-3">
        <span className="text-[0.72rem] text-nb-gray-400" data-pair-count>Showing {Math.min(logs.length, total)} of {total} requests</span>
        {total > logs.length && !atLimit && (
          <Button variant="secondary" size="xs" onClick={() => setLimit(nextPairLimit(limit))} disabled={q.isFetching} data-testid="pair-load-more">
            {q.isFetching ? 'Loading…' : 'Load More'}
          </Button>
        )}
        <Button variant="secondary" size="xs" onClick={onDrill} data-testid="pair-view-details">
          {atLimit && total > logs.length ? 'Open In Detailed View' : 'View Full Details'} <ArrowRight size={13} />
        </Button>
      </div>
    </div>
  );
}

type Props = {
  rows: SummaryRow[];
  isLoading: boolean;
  hasFilters: boolean;
  perPage: number;
  onPerPage: (n: number) => void;
  search: string;
  onSearch: (value: string) => void;
  filters: ProxyLogFilters;
  columnFilters: ColumnFiltersState;
  onColumnFiltersChange: (filters: ColumnFiltersState) => void;
  menuFilters: TableFilterDef[];
  chipFilters: TableFilterDef[];
  columnContext: EventColumnContext;
  onDrill: (row: SummaryRow) => void;
  onViewRaw: (event: ProxyAccessLog) => void;
  onRefresh: () => void;
  onResetFilters: () => void;
  toolbarStart: ReactNode;
  headingTarget?: HTMLHeadingElement | null;
};

export function ProxyLogsSummary({
  rows, isLoading, hasFilters, perPage, onPerPage, search, onSearch, filters, columnFilters, onColumnFiltersChange,
  menuFilters, chipFilters, columnContext, onDrill, onViewRaw, onRefresh, onResetFilters, toolbarStart, headingTarget,
}: Props) {
  const [sorting, setSorting] = useState<SortingState>([{ id: 'lastSeen', desc: true }]);
  const query = JSON.stringify([search, filters, perPage]);
  return (
    <DataTable
      data={rows}
      headingTarget={headingTarget}
      isLoading={isLoading}
      inset={false}
      text="Pairs"
      sorting={sorting}
      setSorting={setSorting}
      columns={summaryColumns}
      keepStateInLocalStorage={false}
      keepFiltersInLocalStorage={false}
      initialPageSize={perPage}
      paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
      manualFiltering={true}
      globalFilter={search}
      onGlobalFilterChange={onSearch}
      manualColumnFiltering={true}
      columnFilters={columnFilters}
      onColumnFiltersChange={onColumnFiltersChange}
      hasServerSideFilters={hasFilters}
      showResetFilterButton={false}
      useRowId={true}
      aboveTable={(table) => <TableFilterChips table={table} filters={chipFilters} />}
      columnVisibility={{ [LOG_FILTER.status]: false, [LOG_FILTER.method]: false, [LOG_FILTER.location]: false, ...HIDDEN_PAIR_COLUMNS }}
      renderExpandedRow={(r) => (
        <ProxyPairRequests row={r} search={search} filters={filters} columnContext={columnContext} onDrill={() => onDrill(r)} onViewRaw={onViewRaw} />
      )}
      mobileRows={(table) => <SummaryCards table={table} onDrill={onDrill} />}
      searchPlaceholder="Search by IP, host, path, user..."
      noResultsTitle="No Matching Requests"
      noResultsDescription="Try different filters."
      getStartedCard={
        <GetStartedTest
          icon={<SquareIcon icon={<ReverseProxyIcon className="text-nb-gray-200" size={20} />} color="gray" size="large" />}
          title="No Proxy Events Yet"
          description="No proxy traffic yet. Events appear here once your reverse proxy services start serving requests."
        />
      }
    >
      {(table) => (
        <>
          <SyncPageSize table={table} perPage={perPage} onPerPage={onPerPage} />
          <FirstPageOnChange table={table} query={query} />
          {toolbarStart}
          <TableFiltersButton table={table} filters={menuFilters} />
          <DataTableRowsPerPage table={table} />
          <DataTableRefreshButton onClick={onRefresh} />
          <DataTableResetFilterButton table={table} hasServerSideFilters={hasFilters} onClick={onResetFilters} />
        </>
      )}
    </DataTable>
  );
}
