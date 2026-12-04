import { useMemo, useState } from 'react';
import type { ColumnDef, SortingState, Table } from '@tanstack/react-table';
import { Ban, Clock, MoreVertical, PlusCircle, RotateCw, Trash2 } from 'lucide-react';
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
import { useLocalStorage } from '@nb/hooks/useLocalStorage';
import { DateCell, GrantStatusCell, TargetsCell, TimeLeftText, TwoLines } from '@/components/access/AccessCells';
import { ExtendModal, GrantModal } from '@/components/access/GrantModals';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { useConfirm } from '@/contexts/ConfirmContext';
import { grantTimeLeftSortValue, targetNames } from '@/lib/accessManagement';
import { formatMaybeDate } from '@/lib/logfmt';
import { useDeleteGrant, useRevokeGrant } from '@/lib/mutations';
import { useTemporaryAccessGrants } from '@/lib/queries';
import type { TemporaryAccessGrant } from '@/lib/types';

type ActionHandlers = {
  onExtend: (g: TemporaryAccessGrant) => void;
  onRevoke: (g: TemporaryAccessGrant) => void;
  onRemove: (g: TemporaryAccessGrant) => void;
};

function GrantActions({ g, onExtend, onRevoke, onRemove }: { g: TemporaryAccessGrant } & ActionHandlers) {
  const [open, setOpen] = useState(false);
  const pick = (run: () => void) => () => { setOpen(false); run(); };
  return (
    <div className="flex justify-end pr-4" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
          <Button variant="secondary" className="!px-3" aria-label={`Actions for ${g.userLabel}'s grant`} data-testid="grant-actions">
            <MoreVertical size={16} className="shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          {g.status === 'active' ? (
            <>
              <DropdownMenuItem onClick={pick(() => onExtend(g))} data-testid="grant-extend">
                <div className="flex gap-3 items-center"><RotateCw size={14} className="shrink-0" />Extend</div>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={pick(() => onRevoke(g))} variant="danger" data-testid="grant-revoke">
                <div className="flex gap-3 items-center"><Ban size={14} className="shrink-0" />Revoke</div>
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem onClick={pick(() => onRemove(g))} variant="danger" data-testid="grant-remove">
              <div className="flex gap-3 items-center"><Trash2 size={14} className="shrink-0" />Remove From History</div>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function grantColumns(handlers: ActionHandlers): ColumnDef<TemporaryAccessGrant>[] {
  return [
    {
      id: 'user',
      accessorFn: (g) => (g.userLabel || '').toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>User</DataTableHeader>,
      cell: ({ row }) => <TwoLines className="max-w-[220px]" top={row.original.userLabel} bottom={row.original.note} />,
    },
    {
      id: 'targets',
      accessorFn: (g) => targetNames(g.targets).toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Targets</DataTableHeader>,
      cell: ({ row }) => <TargetsCell targets={row.original.targets} />,
    },
    {
      id: 'expires',
      accessorFn: (g) => g.expiresAt || '',
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Expires</DataTableHeader>,
      cell: ({ row }) => <DateCell value={row.original.expiresAt} />,
    },
    {
      id: 'timeLeft',
      accessorFn: grantTimeLeftSortValue,
      sortingFn: 'basic',
      header: ({ column }) => <DataTableHeader column={column}>Time Left</DataTableHeader>,
      cell: ({ row }) => <TimeLeftText g={row.original} />,
    },
    {
      id: 'status',
      accessorFn: (g) => g.status,
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Status</DataTableHeader>,
      cell: ({ row }) => <GrantStatusCell g={row.original} />,
    },
    {
      id: 'actions',
      accessorKey: 'id',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => <GrantActions g={row.original} {...handlers} />,
    },
  ];
}

export function GrantsTable() {
  const { data, isPending, isFetching, error, refetch } = useTemporaryAccessGrants(true);
  const revoke = useRevokeGrant();
  const remove = useDeleteGrant();
  const confirm = useConfirm();
  const [granting, setGranting] = useState(false);
  const [extending, setExtending] = useState<TemporaryAccessGrant | null>(null);
  const [sorting, setSorting] = useLocalStorage<SortingState>('netbird-table-sort/temporary-access-grants', []);

  const revokeGrant = revoke.mutateAsync;
  const removeGrant = remove.mutateAsync;
  const handlers = useMemo<ActionHandlers>(() => {
    const fail = async (title: string, e: unknown) => {
      await confirm({ title, message: (e as Error).message, confirmText: 'OK' });
    };
    return {
      onExtend: (g) => setExtending(g),
      onRevoke: async (g) => {
        const ok = await confirm({
          title: 'Revoke Access?',
          message: `Revoke ${g.userLabel}'s temporary access now? Its policy and group are deleted immediately.`,
          confirmText: 'Revoke',
          icon: <Ban size={18} />,
        });
        if (!ok) return;
        try { await revokeGrant(g.id); } catch (e) { await fail('Revoke Failed', e); }
      },
      onRemove: async (g) => {
        const ok = await confirm({
          title: 'Remove From History?',
          message: `Remove this ${g.status} grant from the list?`,
          confirmText: 'Remove',
        });
        if (!ok) return;
        try { await removeGrant(g.id); } catch (e) { await fail('Remove Failed', e); }
      },
    };
  }, [confirm, revokeGrant, removeGrant]);
  const columns = useMemo(() => grantColumns(handlers), [handlers]);
  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the temporary access grants" onRetry={() => void refetch()} retrying={isFetching} testId="temporary-access" />
    : null;
  const grantButton = (
    <Button variant="primary" onClick={() => setGranting(true)} data-testid="open-grant-access">
      <PlusCircle size={16} /> Grant Access
    </Button>
  );

  return (
    <>
      <DataTable
        uniqueKey="temporary-access-grants"
        text="Grants"
        data={data}
        columns={columns}
        isLoading={isPending && !error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        showSearchAndFilters={false}
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        aboveTable={(table) => (
          <>
            <div className="p-default flex flex-wrap items-center gap-3" data-testid="temporary-access-toolbar">
              <DataTableRowsPerPage table={table} disabled={!data?.length} />
              <DataTableRefreshButton onClick={() => void refetch()} isRefreshing={isFetching} />
              <div className="ml-auto">{grantButton}</div>
            </div>
            {data && errorCallout}
          </>
        )}
        mobileRows={(table) => <GrantCards table={table} handlers={handlers} />}
        getStartedCard={errorCallout ?? (
          <GetStartedTest
            icon={<SquareIcon icon={<Clock size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
            title="No Temporary Access"
            description="Grant a user access to resources for a limited time; it auto-revokes on expiry."
          />
        )}
      />
      {granting && <GrantModal onClose={() => setGranting(false)} />}
      {extending && <ExtendModal grant={extending} onClose={() => setExtending(null)} />}
    </>
  );
}

function GrantCards({ table, handlers }: { table: Table<TemporaryAccessGrant>; handlers: ActionHandlers }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: g }) => (
        <div key={g.id} className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 p-3">
          <div className="flex items-start justify-between gap-2">
            <TwoLines className="flex-1" top={g.userLabel} bottom={g.note} />
            <GrantStatusCell g={g} />
          </div>
          <div className="mt-2.5"><TargetsCell targets={g.targets} /></div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="text-[0.78rem] text-nb-gray-400 min-w-0 flex flex-wrap items-center gap-x-2">
              <span className="whitespace-nowrap">{formatMaybeDate(g.expiresAt)}</span>
              {g.status === 'active' && <TimeLeftText g={g} className="!text-[0.78rem]" />}
            </div>
            <div className="shrink-0 -mr-4">
              <GrantActions g={g} {...handlers} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
