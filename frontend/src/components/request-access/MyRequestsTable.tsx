import { useMemo, type ReactNode } from 'react';
import type { ColumnDef, FilterFn, SortingFn, SortingState, Table } from '@tanstack/react-table';
import { Ban, KeyRound } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { useLocalStorage } from '@nb/hooks/useLocalStorage';
import { TargetChips } from '@/components/access/targets';
import { MobileSortSelect } from '@/components/ui/MobileSortSelect';
import { formatMaybeDate } from '@/lib/logfmt';
import {
  droppedCount, durationDiffers, durationLabel, durationSortValue, REQUEST_STATUSES, requestedSortValue, requestMatches, shownTargets,
} from '@/lib/requestAccess';
import { ucLabel } from '@/lib/str';
import type { SortOption } from '@/lib/tableSort';
import type { AccessRequest, AccessRequestStatus } from '@/lib/types';

const STATUS_BADGE: Record<AccessRequestStatus, 'netbird' | 'green' | 'red' | 'gray'> = {
  pending: 'netbird', approved: 'green', denied: 'red', cancelled: 'gray', expired: 'gray',
};

const LABELS = { requested: 'Requested', duration: 'For', reason: 'Reason', when: 'When', status: 'Status' };

const SORT_OPTIONS: SortOption[] = Object.entries(LABELS).map(([id, label]) => ({ id, label }));

const ALL_STATUSES = 'all';

const STATUS_FILTER_OPTIONS = [
  { value: ALL_STATUSES, label: 'All Statuses' },
  ...REQUEST_STATUSES.map((s) => ({ value: s, label: ucLabel(s) })),
];

const naturalTextSort: SortingFn<AccessRequest> = (a, b, columnId) =>
  String(a.getValue(columnId)).localeCompare(String(b.getValue(columnId)), undefined, { numeric: true, sensitivity: 'base' });

const searchFilter: FilterFn<AccessRequest> = (row, _columnId, value) => requestMatches(row.original, String(value ?? ''));

function StatusBadge({ request }: { request: AccessRequest }) {
  return <Badge variant={STATUS_BADGE[request.status] || 'gray'}>{ucLabel(request.status)}</Badge>;
}

function DenialNote({ request, className }: { request: AccessRequest; className?: string }) {
  if (request.status !== 'denied' || !request.decisionNote) return null;
  return <div className={`text-xs text-red-500 break-words ${className ?? ''}`} title={request.decisionNote}>Denied: {request.decisionNote}</div>;
}

function RequestedTargets({ request }: { request: AccessRequest }) {
  const dropped = droppedCount(request);
  return (
    <div className="min-w-0">
      <div className="nb-legacy"><TargetChips targets={shownTargets(request)} /></div>
      {request.kind === 'bypass' && request.extendBypass && <span className="block mt-1 text-xs text-nb-gray-400">Bypass extension</span>}
      {request.kind === 'bypass' && request.tempDevice && (
        <span className="block mt-1 text-xs text-yellow-700 dark:text-yellow-400">Temporary device - deleted when the bypass expires</span>
      )}
      {dropped > 0 && (
        <span className="block mt-1 text-xs text-nb-gray-400">{dropped} requested target{dropped === 1 ? ' was' : 's were'} not granted</span>
      )}
    </div>
  );
}

function CancelButton({ request, onCancel }: { request: AccessRequest; onCancel: (r: AccessRequest) => void }) {
  if (request.status !== 'pending') return null;
  return (
    <Button
      variant="secondary"
      size="xs"
      className="!px-2.5 hover:!text-red-500"
      aria-label="Cancel Request"
      title="Cancel Request"
      onClick={() => onCancel(request)}
      data-testid="request-cancel"
    >
      <Ban size={14} />
    </Button>
  );
}

function makeColumns(onCancel: (r: AccessRequest) => void): ColumnDef<AccessRequest>[] {
  return [
    {
      id: 'requested',
      accessorFn: requestedSortValue,
      sortingFn: naturalTextSort,
      header: ({ column }) => <DataTableHeader column={column}>{LABELS.requested}</DataTableHeader>,
      cell: ({ row }) => <RequestedTargets request={row.original} />,
    },
    {
      id: 'duration',
      accessorFn: durationSortValue,
      sortingFn: 'basic',
      header: ({ column }) => <DataTableHeader column={column}>{LABELS.duration}</DataTableHeader>,
      cell: ({ row }) => (
        <div className="whitespace-nowrap">
          <span className="text-sm text-nb-gray-200">{durationLabel(row.original)}</span>
          {durationDiffers(row.original) && <span className="block text-xs text-nb-gray-400">Requested {row.original.requestedMinutes} min</span>}
        </div>
      ),
    },
    {
      id: 'reason',
      accessorFn: (r) => r.reason || undefined,
      sortingFn: naturalTextSort,
      sortUndefined: 'last',
      header: ({ column }) => <DataTableHeader column={column}>{LABELS.reason}</DataTableHeader>,
      cell: ({ row }) => (
        <span className="block max-w-[260px] text-sm text-nb-gray-400 line-clamp-2 break-words" title={row.original.reason || undefined}>
          {row.original.reason || '-'}
        </span>
      ),
    },
    {
      id: 'when',
      accessorFn: (r) => r.createdAt || '',
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>{LABELS.when}</DataTableHeader>,
      cell: ({ row }) => <span className="text-sm text-nb-gray-400 whitespace-nowrap">{formatMaybeDate(row.original.createdAt)}</span>,
    },
    {
      id: 'status',
      accessorFn: (r) => r.status,
      sortingFn: 'text',
      filterFn: (row, _id, value) => !value || row.original.status === value,
      header: ({ column }) => <DataTableHeader column={column}>{LABELS.status}</DataTableHeader>,
      cell: ({ row }) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge request={row.original} />
          <DenialNote request={row.original} className="max-w-[220px] line-clamp-2" />
        </div>
      ),
    },
    {
      id: 'actions',
      accessorFn: () => '',
      enableSorting: false,
      header: () => null,
      cell: ({ row }) => <div className="flex justify-end"><CancelButton request={row.original} onCancel={onCancel} /></div>,
    },
  ];
}

function RequestCards({ table, onCancel }: { table: Table<AccessRequest>; onCancel: (r: AccessRequest) => void }) {
  return (
    <div className="p-default flex flex-col gap-2.5" data-testid="request-cards">
      {table.getRowModel().rows.map(({ original: r }) => (
        <div key={r.id} className="min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940/40 p-3">
          <div className="flex items-start justify-between gap-2">
            <RequestedTargets request={r} />
            <div className="flex shrink-0 items-center gap-1.5">
              <StatusBadge request={r} />
              <CancelButton request={r} onCancel={onCancel} />
            </div>
          </div>
          {r.reason && <div className="mt-2 text-[0.82rem] text-nb-gray-300 break-words">{r.reason}</div>}
          <DenialNote request={r} className="mt-1" />
          <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-nb-gray-400">
            <span>{formatMaybeDate(r.createdAt)}</span>
            {durationLabel(r) !== '-' && (
              <span>· {durationLabel(r)}{durationDiffers(r) ? ` (requested ${r.requestedMinutes} min)` : ''}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function StatusFilter({ table }: { table: Table<AccessRequest> }) {
  const column = table.getColumn('status');
  const value = (column?.getFilterValue() as string | undefined) || ALL_STATUSES;
  return (
    <div className="w-[170px] max-w-full">
      <SelectDropdown
        value={value}
        onChange={(v) => {
          table.setPageIndex(0);
          column?.setFilterValue(v === ALL_STATUSES ? undefined : v);
        }}
        options={STATUS_FILTER_OPTIONS}
        popoverWidth={170}
        data-testid="request-status-filter"
      />
    </div>
  );
}

export function MyRequestsTable({ requests, isLoading, onCancel, requestButton }: {
  requests: AccessRequest[] | undefined;
  isLoading: boolean;
  onCancel: (r: AccessRequest) => void;
  requestButton: ReactNode;
}) {
  const { pathname } = useLocation();
  const [sorting, setSorting] = useLocalStorage<SortingState>('netbird-table-sort' + pathname, [{ id: 'when', desc: true }]);
  const columns = useMemo(() => makeColumns(onCancel), [onCancel]);
  const noRequests = !requests?.length;

  return (
    <DataTable
      text="My Requests"
      sorting={sorting}
      setSorting={setSorting}
      columns={columns}
      data={requests}
      isLoading={isLoading}
      keepFiltersInLocalStorage={false}
      initialPageSize={25}
      paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
      globalFilterFn={searchFilter}
      searchPlaceholder="Search by target, reason or status..."
      noResultsTitle="No Matching Requests"
      noResultsDescription="Try a different search or status."
      mobileRows={(table) => <RequestCards table={table} onCancel={onCancel} />}
      getStartedCard={
        <GetStartedTest
          icon={<SquareIcon icon={<KeyRound size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
          title="No Requests Yet"
          description="Requests you submit will appear here with their status. Ask for temporary access to a resource, network or access profile."
          button={requestButton}
        />
      }
    >
      {(table) => (
        <>
          <StatusFilter table={table} />
          <MobileSortSelect
            className="md:hidden"
            options={SORT_OPTIONS}
            sorting={table.getState().sorting}
            onSortingChange={table.setSorting}
          />
          <DataTableRowsPerPage table={table} disabled={noRequests} />
        </>
      )}
    </DataTable>
  );
}
