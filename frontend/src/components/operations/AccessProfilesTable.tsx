import { useMemo, useState, type ReactNode } from 'react';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { Layers3, MoreVertical, Pencil, PlusCircle, Share2, ShieldCheck, Trash2 } from 'lucide-react';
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
import { SmallBadge } from '@/components/access/AccessCells';
import { ProfileModal } from '@/components/operations/ProfileModal';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { useConfirm } from '@/contexts/ConfirmContext';
import { leftoverText, profileDeleteMessage, profileMatches, protoPortsLabel } from '@/lib/accessProfiles';
import { useDeleteAccessProfile } from '@/lib/mutations';
import { useAccessProfiles, useAccessProfileUsage } from '@/lib/queries';
import type { AccessProfile } from '@/lib/types';

type Handlers = { onEdit: (p: AccessProfile) => void; onDelete: (p: AccessProfile) => void; inUse: (p: AccessProfile) => boolean };

const searchProfiles: FilterFn<AccessProfile> = (row, _id, value) => profileMatches(row.original, String(value ?? ''));

function TypeBadges({ p }: { p: AccessProfile }) {
  return (
    <div className="flex items-center gap-1.5">
      <SmallBadge variant={p.shared ? 'blue-darker' : 'gray'}>{p.shared ? 'Shared' : 'Direct'}</SmallBadge>
      {p.postureChecks?.length > 0 && (
        <SmallBadge variant="yellow"><ShieldCheck size={11} />{p.postureChecks.length}</SmallBadge>
      )}
    </div>
  );
}

function SourcesCell({ p }: { p: AccessProfile }) {
  if (!p.shared) return <span className="text-xs italic text-nb-gray-400">From network</span>;
  if (!p.sources.length) return <span className="text-xs italic text-nb-gray-400">Any</span>;
  return (
    <div className="flex flex-wrap gap-1.5 max-w-[280px]">
      {p.sources.map((s) => <SmallBadge key={s.id} variant="gray"><Share2 size={11} />{s.name}</SmallBadge>)}
    </div>
  );
}

function ProtoPorts({ p }: { p: AccessProfile }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <SmallBadge variant="gray" className="uppercase">{p.protocol}</SmallBadge>
      <SmallBadge variant="gray" className="uppercase">{protoPortsLabel(p)}</SmallBadge>
    </div>
  );
}

function ProfileActions({ p, onEdit, onDelete, inUse }: { p: AccessProfile } & Handlers) {
  const [open, setOpen] = useState(false);
  const pick = (run: () => void) => () => { setOpen(false); run(); };
  return (
    <div className="flex justify-end pr-4" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
          <Button variant="secondary" className="!px-3" aria-label={`Actions for ${p.name}`} data-testid="profile-actions">
            <MoreVertical size={16} className="shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          <DropdownMenuItem onClick={pick(() => onEdit(p))}>
            <div className="flex gap-3 items-center"><Pencil size={14} className="shrink-0" />Edit</div>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={pick(() => onDelete(p))} variant="danger" data-testid="profile-delete">
            <div className="flex gap-3 items-center">
              <Trash2 size={14} className="shrink-0" />{inUse(p) ? 'Delete (In Use)' : 'Delete'}
            </div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function profileColumns(handlers: Handlers): ColumnDef<AccessProfile>[] {
  return [
    {
      id: 'name',
      accessorFn: (p) => (p.name || '').toLowerCase(),
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Name</DataTableHeader>,
      cell: ({ row }) => <span className="text-sm font-medium text-nb-gray-100">{row.original.name}</span>,
    },
    {
      id: 'type',
      accessorFn: (p) => (p.shared ? 'Shared' : 'Direct'),
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Type</DataTableHeader>,
      cell: ({ row }) => <TypeBadges p={row.original} />,
    },
    {
      id: 'sources',
      accessorFn: (p) => (p.shared && p.sources.length ? p.sources.map((s) => s.name).join(', ').toLowerCase() : undefined),
      sortingFn: 'alphanumeric',
      sortUndefined: 1,
      header: ({ column }) => <DataTableHeader column={column}>Source Groups</DataTableHeader>,
      cell: ({ row }) => <SourcesCell p={row.original} />,
    },
    {
      id: 'protoPorts',
      accessorFn: (p) => `${p.protocol} ${protoPortsLabel(p)}`,
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Protocol &amp; Ports</DataTableHeader>,
      cell: ({ row }) => <ProtoPorts p={row.original} />,
    },
    {
      id: 'resources',
      accessorFn: (p) => (p.shared ? p.resourceCount : -1),
      sortingFn: 'basic',
      header: ({ column }) => <DataTableHeader column={column}>Resources</DataTableHeader>,
      cell: ({ row }) => (row.original.shared
        ? <SmallBadge variant="gray"><Layers3 size={11} />{row.original.resourceCount}</SmallBadge>
        : <span className="text-xs text-nb-gray-400">-</span>),
    },
    {
      id: 'actions',
      accessorKey: 'id',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => <ProfileActions p={row.original} {...handlers} />,
    },
  ];
}

function ProfileCards({ table, handlers }: { table: Table<AccessProfile>; handlers: Handlers }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: p }) => (
        <div key={p.id} className="min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3" data-testid="profile-card">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-medium text-nb-gray-100 break-words">{p.name}</div>
              <div className="mt-1.5"><TypeBadges p={p} /></div>
            </div>
            <div className="shrink-0 -mr-4"><ProfileActions p={p} {...handlers} /></div>
          </div>
          <div className="mt-2.5"><SourcesCell p={p} /></div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <ProtoPorts p={p} />
            {p.shared && <span className="text-xs text-nb-gray-400">{p.resourceCount} resources</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function AccessProfilesTable() {
  const { data, isPending, isFetching, error, refetch } = useAccessProfiles();
  const usage = useAccessProfileUsage();
  const del = useDeleteAccessProfile();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<{ profile: AccessProfile | null } | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);

  const usageData = usage.data;
  const refetchUsage = usage.refetch;
  const deleteProfile = del.mutateAsync;
  const handlers = useMemo<Handlers>(() => {
    const reasonsIn = (u: typeof usageData, p: AccessProfile) => u?.[String(p.id)]?.reasons || [];
    const notice = (title: string, message: ReactNode) => confirm({ title, message, confirmText: 'OK', danger: false });
    return {
      inUse: (p) => reasonsIn(usageData, p).length > 0,
      onEdit: (p) => setEditing({ profile: p }),
      onDelete: async (p) => {
        let reasons = reasonsIn(usageData, p);
        if (reasons.length) reasons = reasonsIn((await refetchUsage()).data, p);
        if (reasons.length) {
          await notice("Can't Delete Profile", (
            <>
              <span className="block">“{p.name}” is in use. Remove it from these first:</span>
              <span className="mt-2 block">{reasons.map((r) => <span key={`${r.kind}:${r.label}`} className="block">- {r.label}</span>)}</span>
            </>
          ));
          return;
        }
        const ok = await confirm({ title: 'Delete Access Profile', message: profileDeleteMessage(p), confirmText: 'Delete' });
        if (!ok) return;
        try {
          const out = await deleteProfile(p.id);
          if (out?.leftover?.length) await notice('Profile Deleted', leftoverText(out.leftover));
        } catch (e) {
          await notice('Delete Failed', (e as Error).message);
        }
      },
    };
  }, [confirm, usageData, refetchUsage, deleteProfile]);
  const columns = useMemo(() => profileColumns(handlers), [handlers]);

  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the access profiles" onRetry={() => void refetch()} retrying={isFetching} testId="access-profiles" />
    : null;
  const addButton = (
    <Button variant="primary" onClick={() => setEditing({ profile: null })} data-testid="add-access-profile">
      <PlusCircle size={16} /> Add Profile
    </Button>
  );

  return (
    <>
      <DataTable
        uniqueKey="operations-access-profiles"
        text="Access Profiles"
        data={data}
        columns={columns}
        isLoading={isPending && !error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        globalFilterFn={searchProfiles}
        searchPlaceholder="Search name..."
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        noResultsTitle="No Matching Profiles"
        noResultsDescription="Try a different search."
        onRowClick={(row) => setEditing({ profile: row.original })}
        aboveTable={() => (data?.length ? errorCallout : null)}
        rightSide={() => addButton}
        mobileRows={(table) => <ProfileCards table={table} handlers={handlers} />}
        getStartedCard={errorCallout ?? (
          <GetStartedTest
            icon={<SquareIcon icon={<Share2 size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
            title="No Access Profiles"
            description="Create a profile to share one policy across resources, or a preset for per-resource policies."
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
      {editing && <ProfileModal profile={editing.profile} onClose={() => setEditing(null)} />}
    </>
  );
}
