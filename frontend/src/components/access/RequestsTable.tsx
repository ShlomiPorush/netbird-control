import { useMemo, useState } from 'react';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { Inbox } from 'lucide-react';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import DataTableResetFilterButton from '@nb/components/table/DataTableResetFilterButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import { formatRadioChip, RadioPicker, type RadioOption } from '@nb/components/table/filters/RadioPicker';
import { TableFilterChips, type TableFilterDef, TableFiltersButton } from '@nb/components/table/TableFilters';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { useLocalStorage } from '@nb/hooks/useLocalStorage';
import {
  DateCell, RequestForCell, RequestReasonCell, RequestStatusCell, RequestTypeBadges, TargetsCell, TwoLines,
} from '@/components/access/AccessCells';
import { RequestReviewModal } from '@/components/access/RequestReviewModal';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import {
  REQUEST_STATUS_LABELS, requestForSortValue, requestForText, requestMatches, requestedText, requestForDiffers, requestTypeSortKey,
  targetNames,
} from '@/lib/accessManagement';
import { formatMaybeDate } from '@/lib/logfmt';
import { useAccessRequests } from '@/lib/queries';
import type { AccessRequest, AccessRequestStatus } from '@/lib/types';

const searchFilter: FilterFn<AccessRequest> = (row, _columnId, value) => requestMatches(row.original, String(value ?? ''));

const STATUS_OPTIONS: RadioOption<AccessRequestStatus | undefined>[] = [
  { value: undefined, label: 'All', dotClass: 'bg-nb-gray-500' },
  { value: 'pending', label: REQUEST_STATUS_LABELS.pending, dotClass: 'bg-yellow-400' },
  { value: 'approved', label: REQUEST_STATUS_LABELS.approved, dotClass: 'bg-green-500' },
  { value: 'denied', label: REQUEST_STATUS_LABELS.denied, dotClass: 'bg-red-500' },
  { value: 'cancelled', label: REQUEST_STATUS_LABELS.cancelled, dotClass: 'bg-nb-gray-700' },
  { value: 'expired', label: REQUEST_STATUS_LABELS.expired, dotClass: 'bg-nb-gray-700' },
];

const KIND_OPTIONS: RadioOption<AccessRequest['kind'] | undefined>[] = [
  { value: undefined, label: 'All' },
  { value: 'access', label: 'Access' },
  { value: 'bypass', label: 'Bypass' },
];

const FILTERS: TableFilterDef[] = [
  {
    id: 'status',
    label: 'Status',
    renderPicker: (p) => (
      <RadioPicker value={p.value as AccessRequestStatus | undefined} onChange={p.onChange} close={p.close} options={STATUS_OPTIONS} />
    ),
    formatChip: (v) => formatRadioChip(v as AccessRequestStatus | undefined, STATUS_OPTIONS),
  },
  {
    id: 'kind',
    label: 'Type',
    renderPicker: (p) => (
      <RadioPicker value={p.value as AccessRequest['kind'] | undefined} onChange={p.onChange} close={p.close} options={KIND_OPTIONS} />
    ),
    formatChip: (v) => formatRadioChip(v as AccessRequest['kind'] | undefined, KIND_OPTIONS),
  },
];

const COLUMNS: ColumnDef<AccessRequest>[] = [
  {
    id: 'requester',
    accessorFn: (r) => (r.requesterName || r.requesterEmail || '').toLowerCase(),
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Requester</DataTableHeader>,
    cell: ({ row }) => <TwoLines className="max-w-[200px]" top={row.original.requesterName} bottom={row.original.requesterEmail} />,
  },
  {
    id: 'type',
    accessorFn: requestTypeSortKey,
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Type</DataTableHeader>,
    cell: ({ row }) => <div className="flex flex-col items-start gap-1"><RequestTypeBadges r={row.original} /></div>,
  },
  {
    id: 'wants',
    accessorFn: (r) => targetNames(r.targets).toLowerCase(),
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Wants Access To</DataTableHeader>,
    cell: ({ row }) => <TargetsCell targets={row.original.targets} />,
  },
  {
    id: 'for',
    accessorFn: requestForSortValue,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>For</DataTableHeader>,
    cell: ({ row }) => <RequestForCell r={row.original} />,
  },
  {
    id: 'reason',
    accessorFn: (r) => (r.reason || '').toLowerCase(),
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Reason</DataTableHeader>,
    cell: ({ row }) => <RequestReasonCell reason={row.original.reason} />,
  },
  {
    id: 'asked',
    accessorFn: (r) => r.createdAt || '',
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>Asked</DataTableHeader>,
    cell: ({ row }) => <DateCell value={row.original.createdAt} />,
  },
  {
    id: 'status',
    accessorFn: (r) => r.status,
    sortingFn: 'text',
    filterFn: 'equalsString',
    header: ({ column }) => <DataTableHeader column={column}>Status</DataTableHeader>,
    cell: ({ row }) => <RequestStatusCell r={row.original} />,
  },
  {
    id: 'kind',
    accessorFn: (r) => r.kind,
    filterFn: 'equalsString',
  },
];

export function RequestsTable() {
  const { data, isPending, isFetching, error, refetch } = useAccessRequests();
  const [review, setReview] = useState<AccessRequest | null>(null);
  const [sorting, setSorting] = useLocalStorage<SortingState>('netbird-table-sort/access-requests', [{ id: 'asked', desc: true }]);
  const pendingCount = useMemo(() => (data || []).filter((r) => r.status === 'pending').length, [data]);

  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the access requests" onRetry={() => void refetch()} retrying={isFetching} testId="access-requests" />
    : null;

  return (
    <>
      <DataTable
        uniqueKey="access-requests"
        text="Access Requests"
        data={data}
        columns={COLUMNS}
        isLoading={isPending && !error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        showResetFilterButton={false}
        globalFilterFn={searchFilter}
        columnVisibility={{ kind: false }}
        searchPlaceholder="Search requester, target or reason..."
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        noResultsTitle="No Matching Requests"
        noResultsDescription="Try a different search or status filter."
        onRowClick={(row) => setReview(row.original)}
        aboveTable={(table) => (
          <>
            {data && errorCallout}
            <TableFilterChips table={table} filters={FILTERS} />
          </>
        )}
        mobileRows={(table) => <RequestCards table={table} onOpen={setReview} />}
        getStartedCard={errorCallout ?? (
          <GetStartedTest
            icon={<SquareIcon icon={<Inbox size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
            title="No Access Requests"
            description="When someone requests access, it appears here (and in Telegram) for approval."
          />
        )}
      >
        {(table) => (
          <>
            <TableFiltersButton table={table} filters={FILTERS} disabled={!data?.length} />
            <DataTableRowsPerPage table={table} disabled={!data?.length} />
            <DataTableRefreshButton onClick={() => void refetch()} isRefreshing={isFetching} />
            <DataTableResetFilterButton
              table={table}
              onClick={() => {
                table.setPageIndex(0);
                table.resetColumnFilters(true);
                table.setGlobalFilter('');
              }}
            />
            {pendingCount > 0 && (
              <span className="self-center text-sm text-nb-gray-400" data-testid="access-requests-pending">{pendingCount} pending</span>
            )}
          </>
        )}
      </DataTable>
      {review && <RequestReviewModal request={review} onClose={() => setReview(null)} />}
    </>
  );
}

function RequestCards({ table, onOpen }: { table: Table<AccessRequest>; onOpen: (r: AccessRequest) => void }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: r }) => (
        <div
          key={r.id}
          role="button"
          tabIndex={0}
          onClick={() => onOpen(r)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(r);
          }}
          className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930 p-3 cursor-pointer transition-colors"
        >
          <div className="flex items-start justify-between gap-2">
            <TwoLines className="flex-1" top={r.requesterName} bottom={r.requesterEmail} />
            <RequestStatusCell r={r} align="end" />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <RequestTypeBadges r={r} />
            <TargetsCell targets={r.targets} />
          </div>
          {r.reason && <div className="mt-2 text-[0.82rem] text-nb-gray-300 break-words">{r.reason}</div>}
          <div className="mt-2 text-[0.76rem] text-nb-gray-400">
            {formatMaybeDate(r.createdAt)}
            {requestForText(r) !== '-' && (
              <> · For: {requestForText(r)}{requestForDiffers(r) ? ` (requested ${requestedText(r)})` : ''}</>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
