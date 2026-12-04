import { useMemo, useState } from 'react';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { CheckCircle2, RotateCcw, ShieldOff } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import DataTableResetFilterButton from '@nb/components/table/DataTableResetFilterButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import { formatRadioChip, RadioPicker, type RadioOption } from '@nb/components/table/filters/RadioPicker';
import { TableFilterChips, type TableFilterDef, TableFiltersButton } from '@nb/components/table/TableFilters';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { cn } from '@nb/utils/helpers';
import { ReviewDecision, ReviewItemText, ReviewKindBadge } from '@/components/access/ReviewCells';
import { LoadErrorCallout } from '@/components/ui/LoadErrorCallout';
import { useConfirm } from '@/contexts/ConfirmContext';
import { reviewItemMatches, reviewKindOptions, reviewKindRank, revokeMessage, roundProgress, sortReviewItems } from '@/lib/accessReview';
import { formatMaybeDate } from '@/lib/logfmt';
import { useCancelRecert, useDecideRecertItem, useStartRecert } from '@/lib/mutations';
import { useRecertification } from '@/lib/queries';
import type { RecertItem, Recertification } from '@/lib/types';

type Decide = (item: RecertItem, decision: 'keep' | 'revoke') => void;

const searchFilter: FilterFn<RecertItem> = (row, _columnId, value) => reviewItemMatches(row.original, String(value ?? ''));

function DecisionButtons({ item, onDecide, busy }: { item: RecertItem; onDecide: Decide; busy: boolean }) {
  return (
    <div className="flex items-center gap-2 justify-end" onClick={(e) => e.stopPropagation()}>
      <Button variant="secondary" size="xs" onClick={() => onDecide(item, 'keep')} disabled={busy} data-testid="review-keep">
        <CheckCircle2 size={14} /> Keep
      </Button>
      <Button variant="danger-outline" size="xs" onClick={() => onDecide(item, 'revoke')} disabled={busy} data-testid="review-revoke">
        <ShieldOff size={14} /> Revoke
      </Button>
    </div>
  );
}

function ItemActions({ item, onDecide, busy }: { item: RecertItem; onDecide: Decide; busy: boolean }) {
  return item.status === 'pending'
    ? <DecisionButtons item={item} onDecide={onDecide} busy={busy} />
    : <div className="flex justify-end"><ReviewDecision item={item} align="end" /></div>;
}

function itemColumns(onDecide: Decide, busy: boolean): ColumnDef<RecertItem>[] {
  return [
    {
      id: 'kind',
      accessorFn: (it) => reviewKindRank(it.kind),
      sortingFn: 'basic',
      filterFn: (row, _id, value) => !value || row.original.kind === value,
      header: ({ column }) => <DataTableHeader column={column}>Type</DataTableHeader>,
      cell: ({ row }) => <ReviewKindBadge item={row.original} />,
    },
    {
      id: 'access',
      accessorFn: (it) => it.label.toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Standing Access</DataTableHeader>,
      cell: ({ row }) => <ReviewItemText item={row.original} className="max-w-[480px] min-w-[220px] py-1" />,
    },
    {
      id: 'decision',
      accessorFn: (it) => it.status,
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Decision</DataTableHeader>,
      meta: { fit: true },
      cell: ({ row }) => <div className="pr-4"><ItemActions item={row.original} onDecide={onDecide} busy={busy} /></div>,
    },
  ];
}

function RoundSummary({ round, onCancel, cancelling }: {
  round: NonNullable<Recertification['open']>;
  onCancel: () => void;
  cancelling: boolean;
}) {
  const progress = roundProgress(round, Date.now());
  return (
    <div className="p-default pb-5">
      <div className="rounded-md border border-nb-gray-900 bg-nb-gray-940 p-4" data-testid="review-round">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <span className="font-semibold text-nb-gray-100">Round #{round.id}</span>
            <span className="text-nb-gray-400"> · opened {formatMaybeDate(round.startedAt)} · </span>
            <span className={cn(progress.overdue ? 'text-red-500 font-medium' : 'text-nb-gray-400')}>
              due {formatMaybeDate(round.dueAt)}{progress.overdue ? ' (overdue)' : ''}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-nb-gray-200" data-testid="review-progress">{progress.decided}/{progress.total} decided</span>
            <Button
              variant="secondary"
              size="xs"
              onClick={onCancel}
              disabled={cancelling}
              title="Discard this round (already-made decisions stay in effect) and allow starting a fresh one"
              data-testid="review-cancel-round"
            >
              Cancel Round
            </Button>
          </div>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-nb-gray-900 overflow-hidden">
          <div className="h-full bg-netbird transition-all" style={{ width: `${progress.percent}%` }} />
        </div>
      </div>
    </div>
  );
}

export function ReviewRoundPanel() {
  const { data, isPending, isFetching, error, refetch } = useRecertification();
  const start = useStartRecert();
  const cancel = useCancelRecert();
  const decide = useDecideRecertItem();
  const confirm = useConfirm();
  const [actionError, setActionError] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);

  const open = data?.open ?? null;
  const items = useMemo(() => sortReviewItems(open?.items || []), [open]);
  const kindOptions = useMemo<RadioOption<string | undefined>[]>(
    () => [{ value: undefined, label: 'All' }, ...reviewKindOptions(items)],
    [items],
  );
  const filters = useMemo<TableFilterDef[]>(() => [{
    id: 'kind',
    label: 'Type',
    renderPicker: (p) => (
      <RadioPicker value={p.value as string | undefined} onChange={p.onChange} close={p.close} options={kindOptions} />
    ),
    formatChip: (v) => formatRadioChip(v as string | undefined, kindOptions),
  }], [kindOptions]);

  const decideItem = decide.mutateAsync;
  const onDecide = useMemo<Decide>(() => async (item, decision) => {
    setActionError('');
    if (decision === 'revoke') {
      const ok = await confirm({ title: 'Revoke Standing Access', message: revokeMessage(item), confirmText: 'Revoke' });
      if (!ok) return;
    }
    try { await decideItem({ id: item.id, decision }); } catch (e) { setActionError((e as Error).message); }
  }, [confirm, decideItem]);
  const columns = useMemo(() => itemColumns(onDecide, decide.isPending), [onDecide, decide.isPending]);

  const onStart = async () => {
    setActionError('');
    try { await start.mutateAsync(); } catch (e) { setActionError((e as Error).message); }
  };

  const onCancel = async () => {
    setActionError('');
    const ok = await confirm({
      title: 'Cancel Review Round',
      message: 'Discard this round and its remaining items? Decisions already made stay in effect (revokes are not undone). You can start a fresh round right away.',
      confirmText: 'Cancel Round',
    });
    if (!ok) return;
    try { await cancel.mutateAsync(); } catch (e) { setActionError((e as Error).message); }
  };

  const errorLine = actionError ? <div className="p-default pb-4"><Callout variant="error" data-testid="review-error">{actionError}</Callout></div> : null;

  if (error && !data) {
    return <div className="p-default py-6"><LoadErrorCallout error={error} noun="the access review" onRetry={() => void refetch()} retrying={isFetching} testId="access-review" /></div>;
  }

  if (data && !open) {
    return (
      <>
        {errorLine}
        <GetStartedTest
          icon={<SquareIcon icon={<RotateCcw size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
          title="No Review Round Open"
          description={data.enabled
            ? `The next round opens automatically every ${data.intervalDays} days. You can also start one now.`
            : 'Scheduled reviews are disabled (Settings › Security & Alerts) - you can still run one manually.'}
          button={(
            <Button variant="primary" onClick={() => void onStart()} disabled={start.isPending} data-testid="review-start">
              <RotateCcw size={15} /> {start.isPending ? 'Opening...' : 'Start Review Now'}
            </Button>
          )}
        />
      </>
    );
  }

  return (
    <>
      {open && <RoundSummary round={open} onCancel={() => void onCancel()} cancelling={cancel.isPending} />}
      {errorLine}
      <DataTable
        uniqueKey="access-review-items"
        text="Standing Access"
        data={open ? items : undefined}
        columns={columns}
        isLoading={isPending}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={50}
        keepFiltersInLocalStorage={false}
        showResetFilterButton={false}
        globalFilterFn={searchFilter}
        searchPlaceholder="Search access, details or reviewer..."
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        noResultsTitle="No Matching Items"
        noResultsDescription="Try a different search or type filter."
        aboveTable={(table) => <TableFilterChips table={table} filters={filters} />}
        mobileRows={(table) => <ReviewItemCards table={table} onDecide={onDecide} busy={decide.isPending} />}
      >
        {(table) => (
          <>
            <TableFiltersButton table={table} filters={filters} disabled={!items.length} />
            <DataTableRowsPerPage table={table} disabled={!items.length} />
            <DataTableRefreshButton onClick={() => void refetch()} isRefreshing={isFetching} />
            <DataTableResetFilterButton
              table={table}
              onClick={() => {
                table.setPageIndex(0);
                table.resetColumnFilters(true);
                table.setGlobalFilter('');
              }}
            />
          </>
        )}
      </DataTable>
    </>
  );
}

function ReviewItemCards({ table, onDecide, busy }: { table: Table<RecertItem>; onDecide: Decide; busy: boolean }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: it }) => (
        <div key={it.id} className="min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3" data-testid="review-card">
          <ReviewKindBadge item={it} />
          <ReviewItemText item={it} className="mt-2" />
          <div className="mt-3"><ItemActions item={it} onDecide={onDecide} busy={busy} /></div>
        </div>
      ))}
    </div>
  );
}
