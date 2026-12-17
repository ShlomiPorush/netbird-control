// Modified by netbird-control on 2026-12-04. See NOTICE.md.
import Button from "@nb/components/Button";
import FullTooltip from "@nb/components/FullTooltip";
import SquareIcon from "@nb/components/SquareIcon";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import GetStartedTest from "@nb/components/ui/GetStartedTest";
import { useQueryClient } from "@tanstack/react-query";
import { ColumnDef, FilterFn, SortingState } from "@tanstack/react-table";
import { HelpCircle, PlusCircle } from "lucide-react";
import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import MSPIcon from "@nb/assets/icons/MSPIcon";
import { useTenants } from "@nb/cloud/msp/contexts/TenantsProvider";
import { MSPTenantDocsLink } from "@nb/cloud/msp/MSPTenantDocsLink";
import { TenantActionCell } from "@nb/cloud/msp/table/TenantActionCell";
import { TenantNameCell } from "@nb/cloud/msp/table/TenantNameCell";
import { TenantPeersCell } from "@nb/cloud/msp/table/TenantPeersCell";
import { TenantPlanCell } from "@nb/cloud/msp/table/TenantPlanCell";
import { TenantPlanCostCell } from "@nb/cloud/msp/table/TenantPlanCostCell";
import { TenantUsersCell } from "@nb/cloud/msp/table/TenantUsersCell";
import { useLocalStorage } from "@nb/hooks/useLocalStorage";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import { ReadinessChip } from "@/components/tenants/ReadinessChip";
import { TenantCards } from "@/components/tenants/TenantCards";
import { TenantStatusBadge } from "@/components/tenants/TenantStatusBadge";
import { LoadErrorCallout } from "@/components/common/LoadErrorCallout";
import { formatTimestamp } from "@/lib/logfmt";
import {
  estimatedMonthlyCost,
  planTier,
  readinessPassed,
  tenantMatches,
  tenantStatus,
} from "@/lib/mspTenants";
import type { MspBillingPlan, MspTenant } from "@/lib/types";

const ROW_CLICK_IGNORED = new Set(["actions"]);

const searchFilter: FilterFn<MspTenant> = (row, _columnId, value) =>
  tenantMatches(row.original, String(value ?? ""));

const CostCell = ({ tenant }: { tenant: MspTenant }) => {
  const { plans, currency } = useTenants();
  return (
    <TenantPlanCostCell tenant={tenant} plans={plans} currency={currency} />
  );
};

const PlanCell = ({ tenant }: { tenant: MspTenant }) => {
  const { openEditTenantModal } = useTenants();
  return (
    <TenantPlanCell
      status={tenant.status}
      plan={tenant.plan}
      onUpgrade={() => openEditTenantModal(tenant, "plan")}
    />
  );
};

const tenantsTableColumns = (
  plans: MspBillingPlan[] | undefined,
): ColumnDef<MspTenant>[] => [
  {
    id: "name",
    accessorFn: (t) => (t.name || t.domain).toLowerCase(),
    sortingFn: "text",
    header: ({ column }) => (
      <DataTableHeader column={column}>Tenant</DataTableHeader>
    ),
    meta: { minWidth: 240 },
    cell: ({ row }) => <TenantNameCell tenant={row.original} />,
  },
  {
    id: "status",
    accessorFn: (t) => tenantStatus(t.status).label,
    sortingFn: "text",
    header: ({ column }) => (
      <DataTableHeader column={column}>Status</DataTableHeader>
    ),
    cell: ({ row }) => (
      <div className={"flex"}>
        <TenantStatusBadge status={row.original.status} />
      </div>
    ),
  },
  {
    id: "plan",
    accessorFn: (t) => (t.plan ? planTier(t.plan) : ""),
    sortingFn: "text",
    header: ({ column }) => (
      <DataTableHeader column={column}>Plan</DataTableHeader>
    ),
    cell: ({ row }) => <PlanCell tenant={row.original} />,
  },
  {
    id: "users",
    accessorFn: (t) => t.usage?.activeUsers ?? -1,
    sortingFn: "basic",
    header: ({ column }) => (
      <DataTableHeader column={column}>Users</DataTableHeader>
    ),
    cell: ({ row }) => <TenantUsersCell tenant={row.original} />,
  },
  {
    id: "peers",
    accessorFn: (t) => t.usage?.activePeers ?? -1,
    sortingFn: "basic",
    header: ({ column }) => (
      <DataTableHeader column={column}>Peers</DataTableHeader>
    ),
    cell: ({ row }) => <TenantPeersCell tenant={row.original} />,
  },
  {
    id: "cost",
    accessorFn: (t) => estimatedMonthlyCost(t, plans) ?? -1,
    sortingFn: "basic",
    header: ({ column }) => (
      <DataTableHeader column={column}>
        Est. Cost / Month
        <FullTooltip
          content={
            <div className={"text-xs max-w-xs"}>
              The estimated price is calculated based on the number of active
              users and active peers.
            </div>
          }
          interactive={false}
        >
          <HelpCircle
            size={12}
            className={
              "text-nb-gray-300 hover:text-netbird transition-all cursor-pointer mr-2"
            }
          />
        </FullTooltip>
      </DataTableHeader>
    ),
    cell: ({ row }) => <CostCell tenant={row.original} />,
  },
  {
    id: "readiness",
    accessorFn: (t) => readinessPassed(t.readiness),
    sortingFn: "basic",
    header: ({ column }) => (
      <DataTableHeader column={column}>Readiness</DataTableHeader>
    ),
    cell: ({ row }) =>
      row.original.readiness ? (
        <ReadinessChip readiness={row.original.readiness} />
      ) : (
        <EmptyRow />
      ),
  },
  {
    id: "created_at",
    accessorFn: (t) => t.createdAt || "",
    sortingFn: "text",
    header: ({ column }) => (
      <DataTableHeader column={column}>Created</DataTableHeader>
    ),
    cell: ({ row }) =>
      row.original.createdAt ? (
        <span className={"text-sm text-nb-gray-400 whitespace-nowrap"}>
          {formatTimestamp(row.original.createdAt)}
        </span>
      ) : (
        <EmptyRow />
      ),
  },
  {
    id: "actions",
    accessorKey: "id",
    header: "",
    enableSorting: false,
    meta: { fit: true },
    cell: ({ row }) => <TenantActionCell tenant={row.original} />,
  },
];

type Props = {
  tenants?: MspTenant[];
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  headingTarget?: HTMLHeadingElement | null;
};

export default function MSPTenantsTable({
  tenants,
  isLoading,
  isFetching,
  error,
  headingTarget,
}: Readonly<Props>) {
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const { openEditTenantModal, plans } = useTenants();

  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + pathname,
    [{ id: "name", desc: false }],
  );

  const columns = useMemo(() => tenantsTableColumns(plans), [plans]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["msp-tenants"] });
    qc.invalidateQueries({ queryKey: ["msp-switcher"] });
    qc.invalidateQueries({ queryKey: ["msp-billing-plans"] });
  };

  const noTenants = !tenants || tenants.length === 0;

  return (
    <DataTable
      id="msp-tenants"
      showColumnSettings
      headingTarget={headingTarget}
      text={"Tenants"}
      sorting={sorting}
      setSorting={setSorting}
      columns={columns}
      data={tenants}
      isLoading={isLoading}
      keepFiltersInLocalStorage={false}
      initialPageSize={25}
      paginationPaddingClassName={"px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"}
      globalFilterFn={searchFilter}
      showResetFilterButton={false}
      noResultsTitle={"No Matching Tenants"}
      noResultsDescription={"Try a different search."}
      searchPlaceholder={"Search by name or domain..."}
      aboveTable={() =>
        error && tenants ? (
          <LoadErrorCallout
            error={error}
            noun={"tenants"}
            onRetry={refresh}
            retrying={isFetching}
            testId={"tenants-list"}
          />
        ) : null
      }
      onRowClick={(row, cell) => {
        if (ROW_CLICK_IGNORED.has(cell)) return;
        openEditTenantModal(row.original);
      }}
      mobileRows={(table) => <TenantCards table={table} />}
      getStartedCard={
        error ? (
          <LoadErrorCallout
            error={error}
            noun={"tenants"}
            onRetry={refresh}
            retrying={isFetching}
            testId={"tenants-list"}
          />
        ) : (
          <GetStartedTest
            icon={
              <SquareIcon
                icon={<MSPIcon size={20} className={"fill-nb-gray-200"} />}
                color={"gray"}
                size={"large"}
              />
            }
            title={"Add New Tenant"}
            description={
              "It looks like you don't have any tenants yet. Add a new tenant to get started."
            }
            button={<AddTenantButton />}
            learnMore={<MSPTenantDocsLink />}
          />
        )
      }
      rightSide={() =>
        !noTenants && (
          <div className={"ml-auto flex gap-4 items-center"}>
            <AddTenantButton />
          </div>
        )
      }
    >
      {(table) => (
        <>
          <DataTableRowsPerPage table={table} disabled={noTenants} />
          <DataTableRefreshButton
            onClick={refresh}
            isRefreshing={isFetching}
          />
          <DataTableResetFilterButton
            table={table}
            onClick={() => {
              table.setPageIndex(0);
              table.resetColumnFilters(true);
              table.setGlobalFilter("");
            }}
          />
        </>
      )}
    </DataTable>
  );
}

const AddTenantButton = () => {
  const { openCreateTenantModal } = useTenants();
  return (
    <Button
      variant={"primary"}
      size={"sm"}
      onClick={openCreateTenantModal}
      data-testid={"tenant-add"}
    >
      <PlusCircle size={16} />
      Add Tenant
    </Button>
  );
};
