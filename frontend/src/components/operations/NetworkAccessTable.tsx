import { useMemo, useState } from 'react';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { Eye, Network as NetworkIcon } from 'lucide-react';
import Button from '@nb/components/Button';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { SmallBadge } from '@/components/access/AccessCells';
import { NetworkGrantsModal } from '@/components/operations/NetworkGrantsModal';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { networkAccessSortKey } from '@/lib/networkAccess';
import { useAccessProfiles, useNetworkDefaultProfiles, useNetworks } from '@/lib/queries';
import type { Network, NetworkGrant } from '@/lib/types';

interface Row { network: Network; name: string; defaults: string[] }

const GRANT_VARIANT: Record<NetworkGrant['access'], 'blue-darker' | 'yellow' | 'gray'> = { view: 'blue-darker', source: 'yellow', edit: 'gray' };

const searchNetworks: FilterFn<Row> = (row, _id, value) => {
  const q = String(value ?? '').trim().toLowerCase();
  if (!q) return true;
  const r = row.original;
  return [r.name, ...(r.network.grants || []).map((g) => g.name), ...r.defaults].some((v) => v.toLowerCase().includes(q));
};

function AccessCell({ grants }: { grants: NetworkGrant[] | undefined }) {
  if (!grants?.length) return <SmallBadge variant="yellow">Admins Only</SmallBadge>;
  return (
    <div className="flex flex-wrap gap-1.5 max-w-[320px]">
      {grants.map((g) => (
        <SmallBadge key={`${g.access}:${g.id}`} variant={GRANT_VARIANT[g.access]}>
          {g.access === 'view' && <Eye size={11} />}{g.name}
        </SmallBadge>
      ))}
    </div>
  );
}

function DefaultsCell({ names }: { names: string[] }) {
  if (!names.length) return <span className="text-xs text-nb-gray-400">-</span>;
  return <div className="flex flex-wrap gap-1.5">{names.map((n) => <SmallBadge key={n} variant="blue-darker">{n}</SmallBadge>)}</div>;
}

function columns(onManage: (r: Row) => void): ColumnDef<Row>[] {
  return [
    {
      id: 'name',
      accessorFn: (r) => r.name.toLowerCase(),
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Network</DataTableHeader>,
      cell: ({ row }) => <span className="text-sm font-medium text-nb-gray-100">{row.original.name}</span>,
    },
    {
      id: 'access',
      accessorFn: (r) => networkAccessSortKey(r.network.grants),
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Access</DataTableHeader>,
      cell: ({ row }) => <AccessCell grants={row.original.network.grants} />,
    },
    {
      id: 'defaultProfile',
      accessorFn: (r) => (r.defaults.length ? r.defaults.join(', ').toLowerCase() : undefined),
      sortingFn: 'alphanumeric',
      sortUndefined: 1,
      header: ({ column }) => <DataTableHeader column={column}>Default Profile</DataTableHeader>,
      cell: ({ row }) => <DefaultsCell names={row.original.defaults} />,
    },
    {
      id: 'manage',
      accessorFn: (r) => r.network.id,
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => (
        <div className="flex justify-end pr-4" onClick={(e) => e.stopPropagation()}>
          <Button variant="secondary" size="xs" onClick={() => onManage(row.original)} aria-label={`Manage access to ${row.original.name}`}>Manage</Button>
        </div>
      ),
    },
  ];
}

function NetworkCards({ table, onManage }: { table: Table<Row>; onManage: (r: Row) => void }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: r }) => (
        <div key={r.network.id} className="min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3" data-testid="network-access-card">
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0 text-sm font-medium text-nb-gray-100 break-words">{r.name}</span>
            <Button variant="secondary" size="xs" onClick={() => onManage(r)} aria-label={`Manage access to ${r.name}`}>Manage</Button>
          </div>
          <div className="mt-2.5"><AccessCell grants={r.network.grants} /></div>
          {r.defaults.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-nb-gray-400">Default Profile</span>
              <DefaultsCell names={r.defaults} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function NetworkAccessTable() {
  const networks = useNetworks();
  const defaultsQuery = useNetworkDefaultProfiles();
  const data = networks.data;
  const defaultsMap = defaultsQuery.data;
  const profiles = useAccessProfiles().data;
  const [managing, setManaging] = useState<Row | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  const error = networks.error ?? defaultsQuery.error;
  const isPending = networks.isPending || defaultsQuery.isPending;
  const isFetching = networks.isFetching || defaultsQuery.isFetching;
  const refetch = () => Promise.all([networks.refetch(), defaultsQuery.refetch()]);

  const rows = useMemo<Row[] | undefined>(() => {
    if (!data || !defaultsMap) return undefined;
    const names = new Map((profiles || []).filter((p) => p.shared).map((p) => [p.id, p.name]));
    return data.map((n) => ({
      network: n,
      name: n.name || n.id,
      defaults: (defaultsMap[n.id] || []).map((id) => names.get(id)).filter((x): x is string => !!x),
    }));
  }, [data, defaultsMap, profiles]);
  const cols = useMemo(() => columns(setManaging), []);

  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="network access" onRetry={() => void refetch()} retrying={isFetching} testId="network-access" />
    : null;

  return (
    <>
      <DataTable
        uniqueKey="operations-network-access"
        text="Networks"
        data={rows}
        columns={cols}
        isLoading={isPending && !error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        globalFilterFn={searchNetworks}
        searchPlaceholder="Search network, group or profile..."
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        noResultsTitle="No Matching Networks"
        noResultsDescription="Try a different search."
        onRowClick={(row) => setManaging(row.original)}
        aboveTable={() => (rows?.length ? errorCallout : null)}
        mobileRows={(table) => <NetworkCards table={table} onManage={setManaging} />}
        getStartedCard={errorCallout ?? (
          <GetStartedTest
            icon={<SquareIcon icon={<NetworkIcon size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
            title="No Networks"
            description="Networks appear here once they exist in NetBird."
          />
        )}
      >
        {(table) => (
          <>
            <DataTableRowsPerPage table={table} disabled={!rows?.length} />
            <DataTableRefreshButton onClick={() => void refetch()} isRefreshing={isFetching} />
          </>
        )}
      </DataTable>
      {managing && (
        <NetworkGrantsModal
          networkId={managing.network.id}
          networkName={managing.name}
          currentGrants={managing.network.grants || []}
          currentDefaultProfileIds={defaultsMap?.[managing.network.id] || []}
          onClose={() => setManaging(null)}
        />
      )}
    </>
  );
}
