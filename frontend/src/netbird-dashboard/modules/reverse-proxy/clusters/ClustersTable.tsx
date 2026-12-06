// Modified by netbird-control on 2026-12-05. See NOTICE.md.
import SquareIcon from "@nb/components/SquareIcon";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import {
  formatRadioChip,
  RadioOption,
  RadioPicker,
} from "@nb/components/table/filters/RadioPicker";
import {
  TableFilterChips,
  TableFilterDef,
  TableFiltersButton,
} from "@nb/components/table/TableFilters";
import GetStartedTest from "@nb/components/ui/GetStartedTest";
import type { ColumnDef, FilterFn, SortingState } from "@tanstack/react-table";
import { ServerIcon } from "lucide-react";
import { useMemo, useState } from "react";
import ClustersConnectedCell from "@nb/modules/reverse-proxy/clusters/ClustersConnectedCell";
import ClustersFeaturesCell from "@nb/modules/reverse-proxy/clusters/ClustersFeaturesCell";
import ClustersNameCell from "@nb/modules/reverse-proxy/clusters/ClustersNameCell";
import { ClusterCards } from "@/components/proxy/ProxyInfraCards";
import type { ProxyCluster } from "@/lib/types";

const searchFilter: FilterFn<ProxyCluster> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  return (row.original.address || "").toLowerCase().includes(query);
};

const ClustersColumns: ColumnDef<ProxyCluster>[] = [
  {
    id: "address",
    accessorFn: (row) => row.address || "",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Cluster</DataTableHeader>;
    },
    sortingFn: "text",
    meta: { minWidth: 240 },
    cell: ({ row }) => <ClustersNameCell cluster={row.original} />,
  },
  {
    id: "connectedProxies",
    accessorFn: (row) => row.connectedProxies,
    header: ({ column }) => {
      return (
        <DataTableHeader column={column}>Connected Proxies</DataTableHeader>
      );
    },
    sortingFn: "basic",
    cell: ({ row }) => (
      <ClustersConnectedCell count={row.original.connectedProxies} />
    ),
  },
  {
    id: "features",
    header: () => <span className={"font-medium text-xs"}>Features</span>,
    enableSorting: false,
    meta: { minWidth: 180 },
    cell: ({ row }) => <ClustersFeaturesCell cluster={row.original} />,
  },
  {
    id: "online",
    accessorKey: "online",
    filterFn: "exactMatch",
  },
  {
    id: "type",
    accessorFn: (row) => (row.type === "shared" ? "shared" : "dedicated"),
    filterFn: "exactMatch",
  },
];

type Props = {
  clusters: ProxyCluster[];
  isLoading: boolean;
  onRefresh: () => void;
  headingTarget?: HTMLHeadingElement | null;
};

export default function ClustersTable({
  clusters,
  isLoading,
  onRefresh,
  headingTarget,
}: Readonly<Props>) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "address", desc: false },
  ]);

  const statusOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All", dotClass: "bg-nb-gray-500" },
      { value: true, label: "Online", dotClass: "bg-green-500" },
      { value: false, label: "Offline", dotClass: "bg-red-500" },
    ],
    [],
  );

  const typeOptions = useMemo<RadioOption<string | undefined>[]>(
    () => [
      { value: undefined, label: "All" },
      { value: "shared", label: "Shared" },
      { value: "dedicated", label: "Dedicated" },
    ],
    [],
  );

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      {
        id: "online",
        label: "Status",
        renderPicker: (p) => (
          <RadioPicker
            value={p.value as boolean | undefined}
            onChange={p.onChange}
            close={p.close}
            options={statusOptions}
          />
        ),
        formatChip: (v) =>
          formatRadioChip(v as boolean | undefined, statusOptions),
      },
      {
        id: "type",
        label: "Type",
        renderPicker: (p) => (
          <RadioPicker
            value={p.value as string | undefined}
            onChange={p.onChange}
            close={p.close}
            options={typeOptions}
          />
        ),
        formatChip: (v) =>
          formatRadioChip(v as string | undefined, typeOptions),
      },
    ],
    [statusOptions, typeOptions],
  );

  return (
    <DataTable
      headingTarget={headingTarget}
      isLoading={isLoading}
      inset={false}
      keepStateInLocalStorage={false}
      keepFiltersInLocalStorage={false}
      initialPageSize={25}
      showResetFilterButton={false}
      text={"Clusters"}
      sorting={sorting}
      setSorting={setSorting}
      columns={ClustersColumns}
      data={clusters}
      globalFilterFn={searchFilter}
      searchPlaceholder={"Search by cluster domain..."}
      columnVisibility={{
        online: false,
        type: false,
      }}
      aboveTable={(table) => (
        <TableFilterChips table={table} filters={filterDefs} />
      )}
      paginationPaddingClassName={"px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"}
      noResultsTitle={"No Matching Clusters"}
      noResultsDescription={"No clusters match your filters."}
      mobileRows={(table) => <ClusterCards table={table} />}
      getStartedCard={
        <GetStartedTest
          icon={
            <SquareIcon
              icon={<ServerIcon className={"text-nb-gray-200"} size={20} />}
              color={"gray"}
              size={"large"}
            />
          }
          title={"No Clusters"}
          description={"No proxy clusters are visible for this account."}
        />
      }
    >
      {(table) => (
        <>
          <TableFiltersButton
            table={table}
            filters={filterDefs}
            disabled={clusters.length === 0}
          />
          <DataTableRefreshButton onClick={onRefresh} />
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
