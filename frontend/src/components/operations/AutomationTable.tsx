import { useMemo, useState } from 'react';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { FlaskConical, ListChecks, MoreVertical, Pencil, PlusCircle, RefreshCw, Stethoscope, Trash2, Workflow } from 'lucide-react';
import Button from '@nb/components/Button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@nb/components/DropdownMenu';
import FullTooltip from '@nb/components/FullTooltip';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { DiagnosticsModal } from '@/components/operations/DiagnosticsModal';
import { DryRunModal } from '@/components/operations/DryRunModal';
import { IntegrationModal } from '@/components/operations/IntegrationModal';
import { PortReviewModal, type ReviewTarget } from '@/components/operations/PortReviewModal';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { useConfirm } from '@/contexts/ConfirmContext';
import {
  portRunSummary, relTime, runSummary, scheduleLabel, statusLabel, statusSortKey, statusVariant, toInput, usesSites, type Tone,
} from '@/lib/automationView';
import { useDeleteAutomation, useDryRunAutomation, useRunAutomation, useTestAutomation } from '@/lib/mutations';
import { useAutomations, useNetworks } from '@/lib/queries';
import type { Automation } from '@/lib/types';

type AutomationRow = Automation & { networkName: string };
type RunMessage = { id: number; text: string; tone: Tone };
type Dialog =
  | { kind: 'edit'; automation: Automation | null }
  | { kind: 'diag'; automation: Automation }
  | { kind: 'review'; automation: ReviewTarget }
  | { kind: 'dry'; automation: Automation };

type RowContext = {
  runMsg: RunMessage | null;
  syncing: number | null;
  syncBusy: boolean;
  dryBusy: boolean;
  onSync: (a: Automation) => void;
  onDryRun: (a: Automation) => void;
  onDiagnostics: (a: Automation) => void;
  onEdit: (a: Automation) => void;
  onDelete: (a: Automation) => void;
};

const TONE_CLASS: Record<Tone, string> = {
  ok: 'text-green-500',
  warn: 'text-yellow-500',
  err: 'text-red-500',
};

function StatusBadges({ a }: { a: Automation }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <SmallBadge variant={a.enabled ? 'green' : 'gray'}>{a.enabled ? 'Enabled' : 'Disabled'}</SmallBadge>
      {a.lastStatus && <SmallBadge variant={statusVariant(a.lastStatus)}>{statusLabel(a.lastStatus)}</SmallBadge>}
    </div>
  );
}

function hasLastError(a: Automation): boolean {
  return (a.lastStatus === 'error' || a.lastStatus === 'warning') && !!a.lastError;
}

function LastError({ a, ctx, className }: { a: Automation; ctx: RowContext; className?: string }) {
  const errorClass = a.lastStatus === 'error' ? 'text-red-500' : 'text-yellow-500';
  if (a.kind === 'ports') {
    return (
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); ctx.onDryRun(a); }}
        className={cn('block text-left text-xs hover:underline', errorClass, className)}
        data-testid="automation-show-issues"
      >
        {a.lastError}
      </button>
    );
  }
  return <span className={cn('block text-xs', errorClass, className)}>{a.lastError}</span>;
}

function TypeBadge({ a }: { a: Automation }) {
  return <SmallBadge variant="gray">{a.kind === 'ports' ? 'Ports' : 'Addresses'}</SmallBadge>;
}

function NameCell({ a, ctx }: { a: Automation; ctx: RowContext }) {
  const message = ctx.runMsg?.id === a.id ? ctx.runMsg : null;
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <span className="text-sm font-medium text-nb-gray-100">{a.name}</span>
      {message && <span className={cn('text-xs break-words', TONE_CLASS[message.tone])} data-testid="automation-run-message">{message.text}</span>}
      {!message && hasLastError(a) && (
        <FullTooltip content={<p className="max-w-[380px] text-sm break-words">{a.lastError}</p>} interactive={false}>
          <span className="min-w-0"><LastError a={a} ctx={ctx} className="truncate max-w-[270px]" /></span>
        </FullTooltip>
      )}
    </div>
  );
}

function RowActions({ a, ctx, compact = false }: { a: Automation; ctx: RowContext; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const pick = (run: () => void) => () => { setOpen(false); run(); };
  return (
    <div className="flex items-center justify-end gap-2 pr-4" onClick={(e) => e.stopPropagation()}>
      <Button
        variant="secondary"
        className="!px-3"
        onClick={() => ctx.onSync(a)}
        disabled={ctx.syncBusy}
        title="Sync now"
        aria-label={`Sync ${a.name} now`}
        data-testid="automation-sync"
      >
        <RefreshCw size={16} className={cn('shrink-0', ctx.syncing === a.id && 'animate-spin')} />
      </Button>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
          <Button variant="secondary" className="!px-3" aria-label={`Actions for ${a.name}`} data-testid="automation-actions">
            <MoreVertical size={16} className="shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          <DropdownMenuItem onClick={pick(() => ctx.onDryRun(a))} disabled={ctx.dryBusy}>
            <div className="flex gap-3 items-center">{a.kind === 'ports' ? <ListChecks size={14} className="shrink-0" /> : <FlaskConical size={14} className="shrink-0" />}
              {a.kind === 'ports' ? 'Review Changes' : 'Dry Run'}
            </div>
          </DropdownMenuItem>
          {(!compact || a.kind === 'ports') && (
            <DropdownMenuItem onClick={pick(() => ctx.onDiagnostics(a))}>
              <div className="flex gap-3 items-center"><Stethoscope size={14} className="shrink-0" />Diagnostics</div>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={pick(() => ctx.onEdit(a))}>
            <div className="flex gap-3 items-center"><Pencil size={14} className="shrink-0" />Edit</div>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={pick(() => ctx.onDelete(a))} variant="danger">
            <div className="flex gap-3 items-center"><Trash2 size={14} className="shrink-0" />Delete</div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function automationColumns(ctx: RowContext): ColumnDef<AutomationRow>[] {
  return [
    {
      id: 'name',
      accessorFn: (a) => a.name || undefined,
      sortingFn: 'alphanumeric',
      sortUndefined: 1,
      header: ({ column }) => <DataTableHeader column={column}>Name</DataTableHeader>,
      cell: ({ row }) => <NameCell a={row.original} ctx={ctx} />,
    },
    {
      id: 'type',
      accessorFn: (a) => a.kind,
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Type</DataTableHeader>,
      cell: ({ row }) => <TypeBadge a={row.original} />,
    },
    {
      id: 'network',
      accessorFn: (a) => a.networkName,
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Target Network</DataTableHeader>,
      cell: ({ row }) => <span className="text-sm text-nb-gray-300">{row.original.networkName}</span>,
    },
    {
      id: 'schedule',
      accessorFn: (a) => a.intervalMinutes || 0,
      sortingFn: 'basic',
      header: ({ column }) => <DataTableHeader column={column}>Schedule</DataTableHeader>,
      cell: ({ row }) => <SmallBadge variant="gray">{scheduleLabel(row.original.intervalMinutes)}</SmallBadge>,
    },
    {
      id: 'lastRun',
      accessorFn: (a) => a.lastRunAt || undefined,
      sortingFn: 'alphanumeric',
      sortUndefined: 1,
      header: ({ column }) => <DataTableHeader column={column}>Last Run</DataTableHeader>,
      cell: ({ row }) => <span className="text-sm text-nb-gray-400" title={row.original.lastRunAt || ''}>{relTime(row.original.lastRunAt)}</span>,
    },
    {
      id: 'status',
      accessorFn: statusSortKey,
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Status</DataTableHeader>,
      cell: ({ row }) => <StatusBadges a={row.original} />,
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => <RowActions key={row.original.id} a={row.original} ctx={ctx} />,
    },
  ];
}

function AutomationCards({ table, ctx }: { table: Table<AutomationRow>; ctx: RowContext }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: a }) => {
        const message = ctx.runMsg?.id === a.id ? ctx.runMsg : null;
        return (
          <div key={a.id} onClick={() => ctx.onEdit(a)} className="min-w-0 cursor-pointer rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3" data-testid="automation-card">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-medium text-nb-gray-100 truncate">{a.name}</div>
                <div className="text-xs text-nb-gray-400 truncate">{a.networkName}</div>
              </div>
              <StatusBadges a={a} />
            </div>
            {message && <div className={cn('mt-1.5 text-xs break-words', TONE_CLASS[message.tone])}>{message.text}</div>}
            {!message && hasLastError(a) && <LastError a={a} ctx={ctx} className="mt-1.5 break-words" />}
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs text-nb-gray-400">
                <TypeBadge a={a} /> <SmallBadge variant="gray">{scheduleLabel(a.intervalMinutes)}</SmallBadge> {relTime(a.lastRunAt)}
              </span>
              <div className="-mr-4"><RowActions a={a} ctx={ctx} compact /></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const searchAutomations: FilterFn<AutomationRow> = (row, _id, value) => {
  const q = String(value ?? '').toLowerCase().trim();
  if (!q) return true;
  const a = row.original;
  return (a.name || '').toLowerCase().includes(q) || a.networkName.toLowerCase().includes(q);
};

export function AutomationTable() {
  const { data, isPending, isFetching, error, refetch } = useAutomations();
  const networks = useNetworks().data;
  const del = useDeleteAutomation();
  const run = useRunAutomation();
  const dry = useDryRunAutomation();
  const test = useTestAutomation();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [runMsg, setRunMsg] = useState<RunMessage | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);

  const netName = useMemo(() => {
    const m = new Map((networks || []).map((n) => [n.id, n.name || n.id]));
    return (id: string) => m.get(id) || id || '-';
  }, [networks]);

  const runSync = run.mutateAsync;
  const runDry = dry.mutateAsync;
  const runTest = test.mutate;
  const deleteAutomation = del.mutateAsync;
  const ctx = useMemo<RowContext>(() => ({
    runMsg,
    syncing: run.isPending ? run.variables ?? null : null,
    syncBusy: run.isPending,
    dryBusy: dry.isPending,
    onSync: (a) => {
      setRunMsg(null);
      if (a.kind === 'ports' && !a.enabled) { setDialog({ kind: 'review', automation: a }); return; }
      runSync(a.id)
        .then((r) => setRunMsg({ id: a.id, ...(a.kind === 'ports' ? portRunSummary(r) : runSummary(r)) }))
        .catch((e: Error) => setRunMsg({ id: a.id, text: e.message, tone: 'err' }));
    },
    onDryRun: (a) => {
      setRunMsg(null);
      if (a.kind === 'ports') { setDialog({ kind: 'review', automation: a }); return; }
      setDialog({ kind: 'dry', automation: a });
      runDry(a.id).catch((e: Error) => setRunMsg({ id: a.id, text: `Dry run failed: ${e.message}`, tone: 'err' }));
    },
    onDiagnostics: (a) => {
      setDialog({ kind: 'diag', automation: a });
      runTest({ id: a.id, payload: toInput(a) });
    },
    onEdit: (a) => setDialog({ kind: 'edit', automation: a }),
    onDelete: async (a) => {
      const ok = await confirm({
        title: 'Delete Automation',
        message: a.kind === 'ports'
          ? `Delete “${a.name}”? Every port it opened closes right away, unless another integration or policy also opens it. Addresses it added that nothing else uses are deleted. To keep the ports open, turn the integration off instead.`
          : `Delete “${a.name}”? Resources it already created stay in NetBird, but will no longer be synced.`,
        confirmText: 'Delete',
      });
      if (!ok) return;
      setRunMsg(null);
      deleteAutomation(a.id).catch((e: Error) => setRunMsg({ id: a.id, text: `Delete failed: ${e.message}`, tone: 'err' }));
    },
  }), [runMsg, run.isPending, run.variables, dry.isPending, runSync, runDry, runTest, deleteAutomation, confirm]);
  const columns = useMemo(() => automationColumns(ctx), [ctx]);
  const rows = useMemo(() => data?.map((a) => ({ ...a, networkName: usesSites(a) ? 'By Site' : netName(a.networkId) })), [data, netName]);

  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the integrations" onRetry={() => void refetch()} retrying={isFetching} testId="automations" />
    : null;
  const addButton = (
    <Button variant="primary" onClick={() => setDialog({ kind: 'edit', automation: null })} data-testid="add-integration">
      <PlusCircle size={16} /> Add Integration
    </Button>
  );

  return (
    <>
      <DataTable
        uniqueKey="operations-automation"
        text="Integrations"
        data={rows}
        columns={columns}
        isLoading={isPending && !error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        globalFilterFn={searchAutomations}
        searchPlaceholder="Search name or network..."
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        noResultsTitle="No Matching Integrations"
        noResultsDescription="Try a different search."
        onRowClick={(row) => setDialog({ kind: 'edit', automation: row.original })}
        aboveTable={() => (data?.length ? errorCallout : null)}
        rightSide={() => <div className="ml-auto flex items-center justify-end">{addButton}</div>}
        mobileRows={(table) => <AutomationCards table={table} ctx={ctx} />}
        getStartedCard={errorCallout ?? (
          <GetStartedTest
            icon={<SquareIcon icon={<Workflow size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
            title="No Integrations"
            description="Add an integration to start auto-provisioning resources from an external source."
            button={addButton}
          />
        )}
      >
        {(table) => (
          <>
            <DataTableRowsPerPage table={table} disabled={!data?.length} />
            <DataTableRefreshButton onClick={() => void refetch()} isRefreshing={isFetching} />
          </>
        )}
      </DataTable>
      {dialog?.kind === 'edit' && (
        <IntegrationModal
          automation={dialog.automation}
          onReview={(target) => setDialog({ kind: 'review', automation: target })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'review' && (
        <PortReviewModal
          automation={dialog.automation}
          onApproved={(r) => { setRunMsg({ id: dialog.automation.id, ...portRunSummary(r) }); setDialog(null); }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'diag' && (
        <DiagnosticsModal
          automation={dialog.automation}
          syncing={ctx.syncing === dialog.automation.id}
          test={{ pending: test.isPending, result: test.data, error: test.error?.message || '' }}
          onRetest={() => runTest({ id: dialog.automation.id, payload: toInput(dialog.automation) })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'dry' && (
        <DryRunModal
          automation={dialog.automation}
          result={dry.data}
          pending={dry.isPending}
          error={dry.error?.message || ''}
          onApproved={(r) => { setRunMsg({ id: dialog.automation.id, ...runSummary(r) }); setDialog(null); }}
          onReload={() => ctx.onDryRun(dialog.automation)}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
