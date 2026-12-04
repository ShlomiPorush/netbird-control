import { useMemo, useState } from 'react';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { Ban, Building2, MoreVertical, Network as NetworkIcon, Pause, Pencil, Play, PlusCircle, ShieldAlert, Trash2 } from 'lucide-react';
import Button from '@nb/components/Button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@nb/components/DropdownMenu';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { AddFromNetworkModal } from '@/components/operations/AddFromNetworkModal';
import { BlocklistEntryModal } from '@/components/operations/BlocklistEntryModal';
import { EnforceBlocklistModal } from '@/components/operations/EnforceBlocklistModal';
import { LoadErrorCallout } from '@/components/ui/LoadErrorCallout';
import { useConfirm } from '@/contexts/ConfirmContext';
import { getTenantMode } from '@/lib/api';
import { blocklistMatches, enforceChip, hasActiveEnforcer, scopeLabel, togglePayload } from '@/lib/blocklistView';
import { useDeleteBlocklist, usePropagateBlocklist, useSaveBlocklist } from '@/lib/mutations';
import { useBlocklist, useMspStatus, useNetworks } from '@/lib/queries';
import type { BlocklistEntry } from '@/lib/types';

type Handlers = {
  onEdit: (e: BlocklistEntry) => void;
  onToggle: (e: BlocklistEntry) => void;
  onDelete: (e: BlocklistEntry) => void;
  netName: (id: string) => string;
};

const searchEntries: FilterFn<BlocklistEntry> = (row, _id, value) => blocklistMatches(row.original, String(value ?? ''));

function AddressCell({ e }: { e: BlocklistEntry }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
      <span className="font-mono text-sm text-nb-gray-100 break-all">{e.value}</span>
      {e.mode === 'limit' && <SmallBadge variant="blue-darker">Max /{e.maxPrefix}</SmallBadge>}
      {e.enabled === false && <SmallBadge variant="gray">Disabled</SmallBadge>}
    </div>
  );
}

function ScopeCell({ e, netName }: { e: BlocklistEntry; netName: (id: string) => string }) {
  if (e.scope === 'all') return <SmallBadge variant="gray">All Networks</SmallBadge>;
  return (
    <div className="flex flex-wrap items-center gap-1.5 max-w-[320px]">
      <SmallBadge variant={e.scope === 'except' ? 'yellow' : 'blue-darker'}>{scopeLabel(e)}</SmallBadge>
      {e.networks.length > 0 && <span className="text-xs text-nb-gray-400 truncate max-w-[260px]">{e.networks.map(netName).join(', ')}</span>}
    </div>
  );
}

function ExistingCell({ e }: { e: BlocklistEntry }) {
  const chip = enforceChip(e);
  if (!chip) return <span className="text-xs text-nb-gray-400">Not touched</span>;
  return <SmallBadge variant={e.enforce === 'delete' ? 'red' : 'yellow'}>{chip}</SmallBadge>;
}

function EntryActions({ e, onEdit, onToggle, onDelete }: { e: BlocklistEntry } & Handlers) {
  const [open, setOpen] = useState(false);
  const pick = (run: () => void) => () => { setOpen(false); run(); };
  const paused = e.enabled === false;
  return (
    <div className="flex justify-end pr-4" onClick={(ev) => ev.stopPropagation()}>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild onClick={(ev) => ev.stopPropagation()}>
          <Button variant="secondary" className="!px-3" aria-label={`Actions for ${e.value}`} data-testid="blocklist-actions">
            <MoreVertical size={16} className="shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          <DropdownMenuItem onClick={pick(() => onToggle(e))}>
            <div className="flex gap-3 items-center">
              {paused ? <Play size={14} className="shrink-0" /> : <Pause size={14} className="shrink-0" />}
              {paused ? 'Enable' : 'Disable'}
            </div>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={pick(() => onEdit(e))}>
            <div className="flex gap-3 items-center"><Pencil size={14} className="shrink-0" />Edit</div>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={pick(() => onDelete(e))} variant="danger">
            <div className="flex gap-3 items-center"><Trash2 size={14} className="shrink-0" />Remove</div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function entryColumns(handlers: Handlers): ColumnDef<BlocklistEntry>[] {
  return [
    {
      id: 'value',
      accessorFn: (e) => e.value || undefined,
      sortingFn: 'alphanumeric',
      sortUndefined: 1,
      header: ({ column }) => <DataTableHeader column={column}>Blocked Address / Range</DataTableHeader>,
      cell: ({ row }) => <AddressCell e={row.original} />,
    },
    {
      id: 'appliesTo',
      accessorFn: (e) => scopeLabel(e),
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Applies To</DataTableHeader>,
      cell: ({ row }) => <ScopeCell e={row.original} netName={handlers.netName} />,
    },
    {
      id: 'existing',
      accessorFn: (e) => enforceChip(e) ?? undefined,
      sortingFn: 'alphanumeric',
      sortUndefined: 1,
      header: ({ column }) => <DataTableHeader column={column}>Existing Resources</DataTableHeader>,
      cell: ({ row }) => <ExistingCell e={row.original} />,
    },
    {
      id: 'note',
      accessorFn: (e) => e.note || undefined,
      sortingFn: 'alphanumeric',
      sortUndefined: 1,
      header: ({ column }) => <DataTableHeader column={column}>Note</DataTableHeader>,
      cell: ({ row }) => <span className="text-sm text-nb-gray-400 break-words">{row.original.note || '-'}</span>,
    },
    {
      id: 'actions',
      accessorKey: 'id',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => <EntryActions key={row.original.id} e={row.original} {...handlers} />,
    },
  ];
}

function EntryCards({ table, handlers }: { table: Table<BlocklistEntry>; handlers: Handlers }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: e }) => (
        <div
          key={e.id}
          className={cn('min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3', e.enabled === false && 'opacity-60')}
          data-testid="blocklist-card"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0"><AddressCell e={e} /></div>
            <div className="shrink-0 -mr-4"><EntryActions e={e} {...handlers} /></div>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <ScopeCell e={e} netName={handlers.netName} />
            <ExistingCell e={e} />
          </div>
          {e.note && <p className="mt-2 text-xs text-nb-gray-400 break-words">{e.note}</p>}
        </div>
      ))}
    </div>
  );
}

export function BlocklistTable() {
  const { data, isPending, isFetching, error, refetch } = useBlocklist();
  const networks = useNetworks().data;
  const save = useSaveBlocklist();
  const del = useDeleteBlocklist();
  const propagate = usePropagateBlocklist();
  const canPropagate = useMspStatus().data?.available === true && !getTenantMode();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<{ entry: BlocklistEntry | null } | null>(null);
  const [fromNetworkOpen, setFromNetworkOpen] = useState(false);
  const [enforceOpen, setEnforceOpen] = useState(false);
  const [sorting, setSorting] = useState<SortingState>([]);
  const entries = useMemo(() => data || [], [data]);
  const canEnforce = hasActiveEnforcer(entries);

  const toggleEntry = save.mutateAsync;
  const deleteEntry = del.mutateAsync;
  const handlers = useMemo<Handlers>(() => {
    const names = new Map((networks || []).map((n) => [n.id, n.name || n.id]));
    return {
      netName: (id) => names.get(id) || id,
      onEdit: (e) => setEditing({ entry: e }),
      onToggle: (e) => {
        toggleEntry({ id: e.id, payload: togglePayload(e) })
          .catch((err: Error) => confirm({ title: 'Failed to Save', message: err.message, confirmText: 'OK', danger: false }));
      },
      onDelete: async (e) => {
        const ok = await confirm({
          title: 'Remove From Blocklist',
          message: `Allow “${e.value}” again? New resources with this address will be permitted.`,
          confirmText: 'Remove',
        });
        if (!ok) return;
        try {
          await deleteEntry(e.id);
        } catch (err) {
          await confirm({ title: 'Remove Failed', message: (err as Error).message, confirmText: 'OK', danger: false });
        }
      },
    };
  }, [networks, toggleEntry, deleteEntry, confirm]);
  const columns = useMemo(() => entryColumns(handlers), [handlers]);

  const onPropagate = async () => {
    const ok = await confirm({
      title: 'Apply To All Tenants',
      message: "This REPLACES every tenant's blocklist with this main account's current entries. Entries limited to specific networks are NOT copied - network ids are account-specific. Continue?",
      confirmText: 'Apply To All Tenants',
    });
    if (!ok) return;
    try {
      const r = await propagate.mutateAsync();
      await confirm({
        title: 'Applied',
        message: `Applied to ${r.tenants} tenant(s) - ${r.copied} entr${r.copied === 1 ? 'y' : 'ies'} copied, ${r.skipped} skipped.${r.errors ? ` ${r.errors} tenant(s) failed.` : ''}`,
        confirmText: 'OK',
        danger: false,
      });
    } catch (err) {
      await confirm({ title: 'Failed to Save', message: (err as Error).message, confirmText: 'OK', danger: false });
    }
  };

  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the blocklist" onRetry={() => void refetch()} retrying={isFetching} testId="blocklist" />
    : null;
  const addButton = (
    <Button variant="primary" onClick={() => setEditing({ entry: null })} data-testid="add-blocklist-entry">
      <PlusCircle size={16} /> Add
    </Button>
  );
  const actions = (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
      {canPropagate && (
        <Button variant="secondary" onClick={() => void onPropagate()} disabled={propagate.isPending} title="Replace every tenant's blocklist with this one">
          <Building2 size={16} /> Apply To All Tenants
        </Button>
      )}
      <Button
        variant="secondary"
        onClick={() => setEnforceOpen(true)}
        disabled={!canEnforce}
        title={canEnforce ? 'Scan existing resources and apply the blocklist' : 'Set an entry to Disable or Delete existing first'}
        data-testid="blocklist-enforce"
      >
        <ShieldAlert size={16} /> Enforce On Existing
      </Button>
      <Button variant="secondary" onClick={() => setFromNetworkOpen(true)} title="Pick addresses from a network's existing resources" data-testid="blocklist-from-network">
        <NetworkIcon size={16} /> Add From Network
      </Button>
      {addButton}
    </div>
  );

  return (
    <>
      <DataTable
        uniqueKey="operations-blocklist"
        text="Blocklist"
        data={data}
        columns={columns}
        isLoading={isPending && !error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        globalFilterFn={searchEntries}
        searchPlaceholder="Search address or note..."
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        noResultsTitle="No Matching Entries"
        noResultsDescription="Try a different search."
        onRowClick={(row) => setEditing({ entry: row.original })}
        rowClassName={(row) => (row.original.enabled === false ? 'opacity-60' : '')}
        aboveTable={() => (data?.length ? errorCallout : null)}
        rightSide={() => actions}
        mobileRows={(table) => <EntryCards table={table} handlers={handlers} />}
        getStartedCard={errorCallout ?? (
          <GetStartedTest
            icon={<SquareIcon icon={<Ban size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
            title="Nothing Blocked"
            description="Add an address or range to prevent it from being used as a resource."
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
      {editing && <BlocklistEntryModal entry={editing.entry} onClose={() => setEditing(null)} />}
      {fromNetworkOpen && <AddFromNetworkModal entries={entries} onClose={() => setFromNetworkOpen(false)} />}
      {enforceOpen && <EnforceBlocklistModal onClose={() => setEnforceOpen(false)} />}
    </>
  );
}
