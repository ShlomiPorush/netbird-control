import { useMemo, useState } from 'react';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { Layers3, ShieldCheck } from 'lucide-react';
import Badge from '@nb/components/Badge';
import Card from '@nb/components/Card';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import MultipleGroups from '@nb/components/ui/MultipleGroups';
import NoResults from '@nb/components/ui/NoResults';
import AccessControlDirectionCell from '@nb/modules/access-control/table/AccessControlDirectionCell';
import AccessControlNameCell from '@nb/modules/access-control/table/AccessControlNameCell';
import AccessControlProtoPortsCell from '@nb/modules/access-control/table/AccessControlProtoPortsCell';
import EmptyRow from '@nb/modules/common-table-rows/EmptyRow';
import type { PolicyRow } from '@/components/policies/policyRules';
import type { Policy, PolicyGroupRef, PolicyResourceRef } from '@/lib/types';
import { ListLoadError } from './ListLoadError';
import { useNetworkRights } from './networkRules';

type RuleRow = PolicyRow & { sourceResource: PolicyResourceRef | null; missing: boolean };

function ruleRows(policies: Policy[]): RuleRow[] {
  return policies.flatMap((policy, index) => {
    const rules = policy.rules?.length ? policy.rules : [{}];
    return rules.map((rule, ruleIndex) => ({
      id: `${policy.id || index}-${ruleIndex}`,
      name: policy.name || policy.id || '',
      description: policy.description || '',
      profileName: policy.profileName,
      enabled: policy.enabled !== false && rule.enabled !== false && !policy.missing,
      sources: rule.sources || [],
      destinations: rule.destinations || [],
      destinationResources: rule.destinationResource ? [rule.destinationResource] : [],
      bidirectional: !!rule.bidirectional,
      protocol: rule.protocol || 'all',
      ports: rule.ports || [],
      postureCheckCount: (policy.postureChecks || []).length,
      policy,
      sourceResource: rule.sourceResource || null,
      missing: !!policy.missing,
    }));
  });
}

function ResourceBadge({ resource }: { resource: PolicyResourceRef }) {
  return (
    <Badge variant="gray" className="gap-1.5 max-w-[220px]">
      <Layers3 size={12} className="shrink-0" />
      <span className="truncate">{resource.name || resource.id}</span>
    </Badge>
  );
}

function Groups({ groups, tab, canOpenGroup }: { groups: PolicyGroupRef[]; tab: string; canOpenGroup: boolean }) {
  return (
    <MultipleGroups groups={groups} redirectGroupTab={tab} disableRedirect={!canOpenGroup} countOnly linkSingleGroup={canOpenGroup} />
  );
}

function SourcesCell({ row, canOpenGroup }: { row: RuleRow; canOpenGroup: boolean }) {
  if (row.missing) return <EmptyRow />;
  if (row.sourceResource) return <ResourceBadge resource={row.sourceResource} />;
  if (!row.sources.length) return <span className="text-xs italic text-nb-gray-400">All</span>;
  return <Groups groups={row.sources} tab="peers" canOpenGroup={canOpenGroup} />;
}

function DestinationsCell({ row, canOpenGroup }: { row: RuleRow; canOpenGroup: boolean }) {
  if (row.missing || (!row.destinations.length && !row.destinationResources.length)) return <EmptyRow />;
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {row.destinationResources.map((resource) => <ResourceBadge key={resource.id} resource={resource} />)}
      {row.destinations.length > 0 && <Groups groups={row.destinations} tab="resources" canOpenGroup={canOpenGroup} />}
    </div>
  );
}

function NameCell({ row, fluid }: { row: RuleRow; fluid?: boolean }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <AccessControlNameCell row={row} fluid={fluid} />
      {row.missing && <Badge variant="red" className="ml-3">{"Couldn't Be Read"}</Badge>}
    </div>
  );
}

const searchFilter: FilterFn<RuleRow> = (row, _columnId, value) => {
  const query = String(value ?? '').toLowerCase().trim();
  if (!query) return true;
  const r = row.original;
  return [r.name, r.description, r.sourceResource?.name, ...r.sources.map((g) => g.name), ...r.destinations.map((g) => g.name), ...r.destinationResources.map((d) => d.name)]
    .some((text) => (text || '').toLowerCase().includes(query));
};

const columns = (canOpenGroup: boolean): ColumnDef<RuleRow>[] => [
  {
    id: 'name',
    accessorFn: (row) => row.name,
    header: ({ column }) => <DataTableHeader column={column}>Name</DataTableHeader>,
    cell: ({ row }) => <NameCell row={row.original} />,
  },
  {
    id: 'sources',
    accessorFn: (row) => row.sourceResource?.name || row.sources.map((g) => g.name).join(', '),
    header: ({ column }) => <DataTableHeader column={column}>Sources</DataTableHeader>,
    cell: ({ row }) => <SourcesCell row={row.original} canOpenGroup={canOpenGroup} />,
  },
  {
    id: 'direction',
    accessorFn: (row) => row.bidirectional,
    header: ({ column }) => <DataTableHeader column={column}>Direction</DataTableHeader>,
    cell: ({ row }) => (row.original.missing ? <EmptyRow /> : <AccessControlDirectionCell bidirectional={row.original.bidirectional} />),
  },
  {
    id: 'destinations',
    accessorFn: (row) => [...row.destinationResources.map((d) => d.name), ...row.destinations.map((g) => g.name)].join(', '),
    header: ({ column }) => <DataTableHeader column={column}>Destinations</DataTableHeader>,
    cell: ({ row }) => <DestinationsCell row={row.original} canOpenGroup={canOpenGroup} />,
  },
  {
    id: 'protocol',
    accessorFn: (row) => row.protocol,
    header: ({ column }) => <DataTableHeader column={column}>Protocol & Ports</DataTableHeader>,
    cell: ({ row }) => (row.original.missing ? <EmptyRow /> : <AccessControlProtoPortsCell protocol={row.original.protocol} ports={row.original.ports} />),
  },
];

function RuleCards({ table, canOpenGroup }: { table: Table<RuleRow>; canOpenGroup: boolean }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => {
        const rule = row.original;
        return (
          <div key={row.id} className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 p-3">
            <div className="-ml-3">
              <NameCell row={rule} fluid />
            </div>
            {!rule.missing && (
              <div className="mt-2.5 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-xs text-nb-gray-400">
                <span>Sources</span>
                <div className="min-w-0"><SourcesCell row={rule} canOpenGroup={canOpenGroup} /></div>
                <span>Direction</span>
                <AccessControlDirectionCell bidirectional={rule.bidirectional} />
                <span>Destinations</span>
                <div className="min-w-0"><DestinationsCell row={rule} canOpenGroup={canOpenGroup} /></div>
                <span>Protocol</span>
                <AccessControlProtoPortsCell protocol={rule.protocol} ports={rule.ports} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function NetworkPoliciesTab({ policies, listed, onRetry }: { policies: Policy[]; listed: boolean; onRetry: () => void }) {
  const { tenantAdmin } = useNetworkRights();
  const rows = useMemo(() => ruleRows(policies), [policies]);
  const tableColumns = useMemo(() => columns(tenantAdmin), [tenantAdmin]);
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }]);

  return (
    <div className="px-4 sm:px-8">
      {listed ? (
        <DataTable
          wrapperComponent={Card}
          wrapperProps={{ className: 'pb-2 w-full' }}
          sorting={sorting}
          setSorting={setSorting}
          minimal
          showSearchAndFilters
          inset={false}
          tableClassName="mt-0"
          text="Policies"
          columns={tableColumns}
          data={rows}
          keepStateInLocalStorage={false}
          keepFiltersInLocalStorage={false}
          initialPageSize={25}
          showResetFilterButton={false}
          globalFilterFn={searchFilter}
          searchPlaceholder="Search by name, group or resource..."
          paginationPaddingClassName="px-0 pt-8"
          noResultsTitle="No Policies Match"
          noResultsDescription="No policies match your search."
          mobileRows={(table) => <RuleCards table={table} canOpenGroup={tenantAdmin} />}
          getStartedCard={
            <NoResults
              className="py-4"
              title="No Policies"
              description="This network has no access-control policies."
              icon={<ShieldCheck size={20} className="text-nb-gray-400" />}
            />
          }
        >
          {(table) => <DataTableRowsPerPage table={table} disabled={rows.length === 0} />}
        </DataTable>
      ) : (
        <ListLoadError what="policies" onRetry={onRetry} />
      )}
    </div>
  );
}
