import { useMemo, useState } from 'react';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { Building2, Filter, MoreVertical, Pencil, PlusCircle, Trash2 } from 'lucide-react';
import Button from '@nb/components/Button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@nb/components/DropdownMenu';
import FancyToggleSwitch from '@nb/components/FancyToggleSwitch';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import { ToggleSwitch } from '@nb/components/ToggleSwitch';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { SmallBadge } from '@/components/access/AccessCells';
import { FilterRuleModal } from '@/components/operations/FilterRuleModal';
import { OpsSection, Panel } from '@/components/operations/OpsParts';
import { LoadErrorCallout } from '@/components/ui/LoadErrorCallout';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useViewer } from '@/contexts/ViewerContext';
import { getTenantMode } from '@/lib/api';
import { FIELD_LABELS, OP_LABELS, fieldLabel, operatorLabel, rulePatch } from '@/lib/eventFiltering';
import { formatTimestamp } from '@/lib/logfmt';
import {
  useDeleteFilterRule, usePropagateFilterRules, usePurgeMatchingEvents, useSaveFilterRule, useScanMatchingEvents, useSetBuiltinNoise,
} from '@/lib/mutations';
import { useFilterRules, useMspStatus } from '@/lib/queries';
import type { FilterRule, MatchingEventsResult } from '@/lib/types';

type Notify = (title: string, message: string) => Promise<unknown>;
type Handlers = { onEdit: (r: FilterRule) => void; onDelete: (r: FilterRule) => void; notify: Notify };

const searchRules: FilterFn<FilterRule> = (row, _id, value) => {
  const q = String(value ?? '').trim().toLowerCase();
  if (!q) return true;
  const r = row.original;
  return [fieldLabel(r.field), operatorLabel(r.operator), r.value].some((v) => v.toLowerCase().includes(q));
};

function RuleText({ r }: { r: FilterRule }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm min-w-0">
      <SmallBadge variant="gray">{fieldLabel(r.field)}</SmallBadge>
      <span className="text-nb-gray-400">{operatorLabel(r.operator)}</span>
      <SmallBadge variant="yellow"><span className="font-mono break-all">{r.value}</span></SmallBadge>
    </div>
  );
}

function RuleToggle({ r, notify }: { r: FilterRule; notify: Notify }) {
  const save = useSaveFilterRule();
  return (
    <ToggleSwitch
      checked={r.enabled}
      disabled={save.isPending}
      size="small"
      aria-label={r.enabled ? 'Disable rule' : 'Enable rule'}
      onCheckedChange={(enabled) => {
        save.mutateAsync({ id: r.id, payload: rulePatch(r, enabled) }).catch((e: Error) => notify('Failed to Save', e.message));
      }}
    />
  );
}

function RuleActions({ r, onEdit, onDelete }: { r: FilterRule } & Handlers) {
  const [open, setOpen] = useState(false);
  const pick = (run: () => void) => () => { setOpen(false); run(); };
  return (
    <div className="flex justify-end pr-4" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
          <Button variant="secondary" className="!px-3" aria-label="Rule actions" data-testid="filter-rule-actions">
            <MoreVertical size={16} className="shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          <DropdownMenuItem onClick={pick(() => onEdit(r))}>
            <div className="flex gap-3 items-center"><Pencil size={14} className="shrink-0" />Edit</div>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={pick(() => onDelete(r))} variant="danger">
            <div className="flex gap-3 items-center"><Trash2 size={14} className="shrink-0" />Delete</div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function ruleColumns(handlers: Handlers): ColumnDef<FilterRule>[] {
  return [
    {
      id: 'field',
      accessorFn: (r) => fieldLabel(r.field),
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Discard Events Where</DataTableHeader>,
      cell: ({ row }) => <RuleText r={row.original} />,
    },
    {
      id: 'enabled',
      accessorFn: (r) => (r.enabled ? 1 : 0),
      sortingFn: 'basic',
      header: ({ column }) => <DataTableHeader column={column}>Enabled</DataTableHeader>,
      cell: ({ row }) => <RuleToggle key={row.original.id} r={row.original} notify={handlers.notify} />,
    },
    {
      id: 'actions',
      accessorKey: 'id',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => <RuleActions key={row.original.id} r={row.original} {...handlers} />,
    },
  ];
}

function RuleCards({ table, handlers }: { table: Table<FilterRule>; handlers: Handlers }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: r }) => (
        <div key={r.id} className="min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3" data-testid="filter-rule-card">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0"><RuleText r={r} /></div>
            <div className="shrink-0 -mr-4"><RuleActions r={r} {...handlers} /></div>
          </div>
          <div className="mt-2.5 flex items-center gap-2 text-xs text-nb-gray-400">
            <RuleToggle r={r} notify={handlers.notify} /> Enabled
          </div>
        </div>
      ))}
    </div>
  );
}

function BuiltinNoise({ value, notify }: { value: boolean | undefined; notify: Notify }) {
  const setBuiltin = useSetBuiltinNoise();
  return (
    <FancyToggleSwitch
      value={value ?? true}
      disabled={value === undefined || setBuiltin.isPending}
      onChange={(next) => setBuiltin.mutate(next, { onError: (e) => void notify('Failed to Save', e.message) })}
      label="Discard Broadcast & Multicast Noise"
      helpText="Built-in filter for 255.255.255.255, subnet broadcasts, 224-239.x multicast and IPv6 ff00::/8 multicast (e.g. ff02::1/ff02::2 NDP)."
      textWrapperClassName="max-w-2xl"
      data-testid="builtin-noise"
    />
  );
}

function PurgeMatching() {
  const scan = useScanMatchingEvents();
  const purge = usePurgeMatchingEvents();
  const confirm = useConfirm();
  const [result, setResult] = useState<MatchingEventsResult | null>(null);
  const [done, setDone] = useState('');

  const runScan = () => {
    setDone('');
    scan.mutate(undefined, { onSuccess: setResult, onError: () => setResult(null) });
  };
  const runPurge = async () => {
    if (!result?.total) return;
    const ok = await confirm({
      title: 'Delete Matching Events',
      message: `Permanently delete ${result.total} stored event(s) that match the current filters? This cannot be undone.`,
      confirmText: `Delete ${result.total}`,
    });
    if (!ok) return;
    purge.mutate(undefined, {
      onSuccess: (r) => {
        setDone(`Deleted ${r.deleted} event(s).`);
        setResult(null);
      },
    });
  };

  return (
    <OpsSection
      title="Clean Up Already-Stored Garbage"
      description="Scan the events already in the database for rows that match the filters above (e.g. ingested before a rule existed, or while a toggle was off), preview them, then delete. Restricted to the configured purge admins."
      testId="purge-matching"
    >
      <Panel>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={runScan} disabled={scan.isPending} data-testid="purge-scan">
            {scan.isPending ? 'Scanning...' : 'Scan For Matching Events'}
          </Button>
          {result && (
            <span className="text-sm text-nb-gray-300">
              Found <span className="font-medium text-nb-gray-100">{result.total}</span> matching <span className="text-nb-gray-400">(scanned {result.scanned})</span>.
            </span>
          )}
          {done && <span className="text-sm text-green-600 dark:text-green-400">{done}</span>}
          {(scan.isError || purge.isError) && <span className="text-sm text-red-700 dark:text-red-400">Something went wrong.</span>}
        </div>

        {result && result.total > 0 && (
          <>
            <div className="mt-4 w-full overflow-x-auto">
              <table className="w-full min-w-[680px] border-y border-nb-gray-900 text-left">
                <thead>
                  <tr className="bg-nb-gray-930/40 text-[0.66rem] uppercase tracking-wide text-nb-gray-400">
                    <th className="h-10 px-3 font-medium">Time</th>
                    <th className="px-3 font-medium">Source</th>
                    <th className="px-3 font-medium">Destination</th>
                    <th className="px-3 font-medium">Event</th>
                  </tr>
                </thead>
                <tbody>
                  {result.sample.map((e) => (
                    <tr key={e.id} className="border-t border-nb-gray-900">
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-nb-gray-400">{formatTimestamp(e.timestamp)}</td>
                      <td className="px-3 py-2"><span className="break-all font-mono text-xs text-nb-gray-300">{e.source_addr || e.source_name || '-'}</span></td>
                      <td className="px-3 py-2"><span className="break-all font-mono text-xs text-nb-gray-300">{e.destination_addr || e.destination_name || '-'}</span></td>
                      <td className="max-w-[220px] truncate px-3 py-2 text-xs text-nb-gray-400">{e.message || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {result.total > result.sample.length && (
              <p className="mt-2 text-xs text-nb-gray-400">Showing the first {result.sample.length} of {result.total}.</p>
            )}
            <div className="mt-3">
              <Button variant="danger" onClick={() => void runPurge()} disabled={purge.isPending} data-testid="purge-delete">
                <Trash2 size={14} /> {purge.isPending ? 'Deleting...' : `Delete ${result.total} Matching Event${result.total === 1 ? '' : 's'}`}
              </Button>
            </div>
          </>
        )}
      </Panel>
    </OpsSection>
  );
}

export function EventFilteringView() {
  const { data, isPending, isFetching, error, refetch } = useFilterRules();
  const del = useDeleteFilterRule();
  const propagate = usePropagateFilterRules();
  const canPropagate = useMspStatus().data?.available === true && !getTenantMode();
  const { viewer } = useViewer();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<{ rule: FilterRule | null } | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  const rules = data?.rules;
  const fields = data?.fields || Object.keys(FIELD_LABELS);
  const operators = data?.operators || Object.keys(OP_LABELS);

  const deleteRule = del.mutateAsync;
  const handlers = useMemo<Handlers>(() => {
    const notify: Notify = (title, message) => confirm({ title, message, confirmText: 'OK', danger: false });
    return {
      notify,
      onEdit: (r) => setEditing({ rule: r }),
      onDelete: async (r) => {
        const ok = await confirm({ title: 'Delete Rule', message: 'Delete this filter rule? Future matching events will be stored again.', confirmText: 'Delete' });
        if (!ok) return;
        try {
          await deleteRule(r.id);
        } catch (e) {
          await notify('Delete Failed', (e as Error).message);
        }
      },
    };
  }, [confirm, deleteRule]);
  const columns = useMemo(() => ruleColumns(handlers), [handlers]);

  const onPropagate = async () => {
    const ok = await confirm({
      title: 'Apply To All Tenants',
      message: "This REPLACES every tenant's event-filtering rules and their built-in noise toggle with this main account's current configuration. Each tenant's existing rules are removed first. Continue?",
      confirmText: 'Apply To All Tenants',
    });
    if (!ok) return;
    try {
      const r = await propagate.mutateAsync();
      await handlers.notify('Applied', `Applied to ${r.tenants} tenant(s) - ${r.rules} rule(s) each.${r.errors ? ` ${r.errors} tenant(s) failed.` : ''}`);
    } catch (e) {
      await handlers.notify('Failed to Save', (e as Error).message);
    }
  };

  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the filter rules" onRetry={() => void refetch()} retrying={isFetching} testId="filter-rules" />
    : null;
  const addButton = (
    <Button variant="primary" onClick={() => setEditing({ rule: null })} data-testid="add-filter-rule">
      <PlusCircle size={16} /> Add Rule
    </Button>
  );
  const actions = (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
      {canPropagate && (
        <Button variant="secondary" onClick={() => void onPropagate()} disabled={propagate.isPending} title="Replace every tenant's event-filtering config with this one">
          <Building2 size={16} /> Apply To All Tenants
        </Button>
      )}
      {addButton}
    </div>
  );

  return (
    <>
      <div className="p-default pb-6">
        <BuiltinNoise value={data?.builtinNoise} notify={handlers.notify} />
      </div>
      <DataTable
        uniqueKey="operations-event-filtering"
        text="Filter Rules"
        data={rules}
        columns={columns}
        isLoading={isPending && !error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        globalFilterFn={searchRules}
        searchPlaceholder="Search rules..."
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        noResultsTitle="No Matching Rules"
        noResultsDescription="Try a different search."
        onRowClick={(row) => setEditing({ rule: row.original })}
        aboveTable={() => (rules?.length ? errorCallout : null)}
        rightSide={() => actions}
        mobileRows={(table) => <RuleCards table={table} handlers={handlers} />}
        getStartedCard={errorCallout ?? (
          <GetStartedTest
            icon={<SquareIcon icon={<Filter size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
            title="No Filter Rules"
            description="All traffic events are stored (except the built-in noise filter above)."
            button={addButton}
          />
        )}
      >
        {(table) => (
          <>
            <DataTableRowsPerPage table={table} disabled={!rules?.length} />
            <DataTableRefreshButton onClick={() => void refetch()} isRefreshing={isFetching} />
          </>
        )}
      </DataTable>
      {viewer.canPurge && (
        <div className="p-default py-8">
          <PurgeMatching />
        </div>
      )}
      {editing && <FilterRuleModal rule={editing.rule} fields={fields} operators={operators} onClose={() => setEditing(null)} />}
    </>
  );
}
