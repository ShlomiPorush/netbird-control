import { useState } from 'react';
import type { ColumnDef, SortingState, Table } from '@tanstack/react-table';
import { ChevronRight, FileClock } from 'lucide-react';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { DateCell, SmallBadge } from '@/components/access/AccessCells';
import { RoundReportModal } from '@/components/access/RoundReportModal';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { formatMaybeDate } from '@/lib/logfmt';
import { useRecertRounds } from '@/lib/queries';
import type { RecertRoundSummary } from '@/lib/types';

function Counts({ r }: { r: RecertRoundSummary }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <SmallBadge variant="green">{r.kept} Kept</SmallBadge>
      <SmallBadge variant={r.revoked > 0 ? 'red' : 'gray'}>{r.revoked} Revoked</SmallBadge>
    </span>
  );
}

const COLUMNS: ColumnDef<RecertRoundSummary>[] = [
  {
    id: 'round',
    accessorFn: (r) => r.id,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>Round</DataTableHeader>,
    cell: ({ row }) => <span className="text-sm font-medium text-nb-gray-100">Round #{row.original.id}</span>,
  },
  {
    id: 'opened',
    accessorFn: (r) => r.startedAt || '',
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Opened</DataTableHeader>,
    cell: ({ row }) => <DateCell value={row.original.startedAt} />,
  },
  {
    id: 'completed',
    accessorFn: (r) => r.completedAt || '',
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Completed</DataTableHeader>,
    cell: ({ row }) => <DateCell value={row.original.completedAt} />,
  },
  {
    id: 'decisions',
    accessorFn: (r) => r.revoked,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>Decisions</DataTableHeader>,
    cell: ({ row }) => <Counts r={row.original} />,
  },
  {
    id: 'open',
    accessorKey: 'id',
    header: '',
    enableSorting: false,
    meta: { fit: true },
    cell: ({ row }) => (
      <div className="pr-4">
        <button type="button" aria-label={`Open the report of Round #${row.original.id}`} className="rounded p-1 text-nb-gray-400 hover:text-nb-gray-100">
          <ChevronRight size={16} />
        </button>
      </div>
    ),
  },
];

export function PastReviewsTable() {
  const { data, isPending, isFetching, error, refetch } = useRecertRounds();
  const [openId, setOpenId] = useState<number | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the past reviews" onRetry={() => void refetch()} retrying={isFetching} testId="past-reviews" />
    : null;

  return (
    <>
      <DataTable
        uniqueKey="access-review-rounds"
        text="Past Reviews"
        data={data}
        columns={COLUMNS}
        isLoading={isPending && !error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        showSearchAndFilters={false}
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        onRowClick={(row) => setOpenId(row.original.id)}
        aboveTable={(table) => (
          <>
            <div className="p-default flex flex-wrap items-center gap-3">
              <DataTableRowsPerPage table={table} disabled={!data?.length} />
              <DataTableRefreshButton onClick={() => void refetch()} isRefreshing={isFetching} />
            </div>
            {data && errorCallout}
          </>
        )}
        mobileRows={(table) => <RoundCards table={table} onOpen={setOpenId} />}
        getStartedCard={errorCallout ?? (
          <GetStartedTest
            icon={<SquareIcon icon={<FileClock size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
            title="No Past Reviews"
            description="Completed review rounds and who decided what appear here."
          />
        )}
      />
      {openId != null && <RoundReportModal id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}

function RoundCards({ table, onOpen }: { table: Table<RecertRoundSummary>; onOpen: (id: number) => void }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: r }) => (
        <button
          key={r.id}
          type="button"
          onClick={() => onOpen(r.id)}
          className="min-w-0 text-left rounded-lg border border-nb-gray-900 bg-nb-gray-940 active:bg-nb-gray-930 p-3 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-nb-gray-100">Round #{r.id}</span>
            <ChevronRight size={16} className="text-nb-gray-400" />
          </div>
          <div className="mt-1 text-[0.78rem] text-nb-gray-400">Completed {formatMaybeDate(r.completedAt)}</div>
          <div className="mt-2.5"><Counts r={r} /></div>
        </button>
      ))}
    </div>
  );
}
