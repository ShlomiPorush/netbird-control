import { useState } from 'react';
import type { ColumnDef, SortingState } from '@tanstack/react-table';
import { ClipboardList, Mail } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import Button from '@nb/components/Button';
import Paragraph from '@nb/components/Paragraph';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { usePortalElement } from '@nb/hooks/usePortalElement';
import { useLocalStorage } from '@nb/hooks/useLocalStorage';
import { TenantNameCell } from '@nb/cloud/msp/table/TenantNameCell';
import { TenantPlanCell } from '@nb/cloud/msp/table/TenantPlanCell';
import { DigestModal } from '@/components/tenants/DigestModal';
import {
  FleetCards,
  FleetClients,
  FleetIntegrations,
  FleetIssues,
  FleetLastEvent,
  FleetPeers,
  FleetStatus,
  FleetUsers,
} from '@/components/tenants/FleetCells';
import { MspGate } from '@/components/tenants/MspGate';
import { MobileSortSelect } from '@/components/common/MobileSortSelect';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { formatTimestamp } from '@/lib/logfmt';
import { planTier, tenantStatus } from '@/lib/mspTenants';
import { useFleetReport } from '@/lib/queries';
import type { SortOption } from '@/lib/tableSort';
import type { FleetReportTenant } from '@/lib/types';

const FLEET_LABELS = {
  name: 'Tenant',
  status: 'Status',
  plan: 'Plan',
  users: 'Users',
  peers: 'Peers',
  clients: 'Clients',
  issues: 'Known Issues',
  integrations: 'Integrations',
  last_event: 'Last Event',
};

const FLEET_SORT_OPTIONS: SortOption[] = Object.entries(FLEET_LABELS).map(([id, label]) => ({ id, label }));

const columns: ColumnDef<FleetReportTenant>[] = [
  {
    id: 'name',
    accessorFn: (t) => (t.name || t.domain).toLowerCase(),
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>{FLEET_LABELS.name}</DataTableHeader>,
    cell: ({ row }) => <TenantNameCell tenant={row.original} />,
  },
  {
    id: 'status',
    accessorFn: (t) => tenantStatus(t.status).label,
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>{FLEET_LABELS.status}</DataTableHeader>,
    cell: ({ row }) => <FleetStatus t={row.original} />,
  },
  {
    id: 'plan',
    accessorFn: (t) => (t.plan ? planTier(t.plan) : ''),
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>{FLEET_LABELS.plan}</DataTableHeader>,
    cell: ({ row }) => <TenantPlanCell status={row.original.status} plan={row.original.plan} />,
  },
  {
    id: 'users',
    accessorFn: (t) => t.users?.total ?? -1,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>{FLEET_LABELS.users}</DataTableHeader>,
    cell: ({ row }) => <FleetUsers t={row.original} />,
  },
  {
    id: 'peers',
    accessorFn: (t) => t.peers.total,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>{FLEET_LABELS.peers}</DataTableHeader>,
    cell: ({ row }) => <FleetPeers t={row.original} />,
  },
  {
    id: 'clients',
    accessorFn: (t) => t.versions.outdated,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>{FLEET_LABELS.clients}</DataTableHeader>,
    cell: ({ row }) => <FleetClients t={row.original} />,
  },
  {
    id: 'issues',
    accessorFn: (t) => t.knownIssues,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>{FLEET_LABELS.issues}</DataTableHeader>,
    cell: ({ row }) => <FleetIssues t={row.original} />,
  },
  {
    id: 'integrations',
    accessorFn: (t) => [t.webhookEvents, t.webhookNotif, t.telegram, t.serviceUser.ok].filter(Boolean).length,
    sortingFn: 'basic',
    header: ({ column }) => <DataTableHeader column={column}>{FLEET_LABELS.integrations}</DataTableHeader>,
    cell: ({ row }) => <FleetIntegrations t={row.original} />,
  },
  {
    id: 'last_event',
    accessorFn: (t) => t.lastEventAt || '',
    sortingFn: 'text',
    header: ({ column }) => <DataTableHeader column={column}>{FLEET_LABELS.last_event}</DataTableHeader>,
    cell: ({ row }) => <FleetLastEvent t={row.original} />,
  },
];

export default function FleetReportPage() {
  const { ref: headingRef, portalTarget } = usePortalElement<HTMLHeadingElement>();

  return (
    <>
      <div className="p-default py-6">
        <h1 ref={headingRef}>Fleet Report</h1>
        <Paragraph>A health and usage summary of every tenant.</Paragraph>
      </div>
      <MspGate>
        <FleetReportTable headingTarget={portalTarget} />
      </MspGate>
    </>
  );
}

function FleetReportTable({ headingTarget }: { headingTarget: HTMLHeadingElement | null }) {
  const { data, isPending, isFetching, error, refetch } = useFleetReport(true);
  const { pathname } = useLocation();
  const [digestOpen, setDigestOpen] = useState(false);
  const [sorting, setSorting] = useLocalStorage<SortingState>('netbird-table-sort' + pathname, [{ id: 'name', desc: false }]);
  const rows = data?.tenants;
  const total = rows?.length ?? 0;
  const retry = () => void refetch();

  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the fleet report" onRetry={retry} retrying={isFetching} testId="fleet-report" />
    : null;

  return (
    <>
      <DataTable
        headingTarget={headingTarget}
        text="Fleet Report"
        sorting={sorting}
        setSorting={setSorting}
        columns={columns}
        data={rows}
        isLoading={isPending && !error}
        keepFiltersInLocalStorage={false}
        initialPageSize={25}
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        showSearchAndFilters={false}
        aboveTable={(table) => (
          <>
            <div className="p-default flex flex-wrap items-center gap-3" data-testid="fleet-report-toolbar">
              <Button variant="secondary" onClick={() => setDigestOpen(true)} data-testid="fleet-report-digest">
                <Mail size={15} /> Digest
              </Button>
              <MobileSortSelect
                className="md:hidden"
                options={FLEET_SORT_OPTIONS}
                sorting={table.getState().sorting}
                onSortingChange={table.setSorting}
              />
              <DataTableRowsPerPage table={table} disabled={!total} />
              {data?.generatedAt && (
                <span className="text-[0.78rem] text-nb-gray-400">
                  {total} tenant{total === 1 ? '' : 's'} - generated {formatTimestamp(data.generatedAt)}
                </span>
              )}
              <div className="ml-auto">
                <DataTableRefreshButton onClick={retry} isRefreshing={isFetching} />
              </div>
            </div>
            {rows && errorCallout}
          </>
        )}
        mobileRows={(table) => <FleetCards table={table} />}
        getStartedCard={
          errorCallout ?? (
            <GetStartedTest
              icon={<SquareIcon icon={<ClipboardList size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
              title="No Tenants"
              description="There are no tenants to report on yet."
            />
          )
        }
      />
      {digestOpen && <DigestModal onClose={() => setDigestOpen(false)} />}
    </>
  );
}
