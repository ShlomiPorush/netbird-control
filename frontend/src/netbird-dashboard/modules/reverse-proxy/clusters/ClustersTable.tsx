// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import SquareIcon from "@nb/components/SquareIcon";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import GetStartedTest from "@nb/components/ui/GetStartedTest";
import type { ColumnDef, FilterFn, SortingState } from "@tanstack/react-table";
import { ServerIcon } from "lucide-react";
import { useState } from "react";
import Badge from "@nb/components/Badge";
import ClustersConnectedCell from "@nb/modules/reverse-proxy/clusters/ClustersConnectedCell";
import ClustersNameCell from "@nb/modules/reverse-proxy/clusters/ClustersNameCell";
import {
  ClusterCards,
  ClusterStatusBadge,
} from "@/components/proxy/ProxyInfraCards";
import type { ProxyCluster } from "@/lib/types";

const searchFilter: FilterFn<ProxyCluster> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  return (
    (row.original.address || "").toLowerCase().includes(query) ||
    (row.original.type || "").toLowerCase().includes(query)
  );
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
    id: "online",
    accessorFn: (row) => (row.online ? 1 : 0),
    header: ({ column }) => {
      return <DataTableHeader column={column}>Status</DataTableHeader>;
    },
    cell: ({ row }) => (
      <div className={"flex"}>
        <ClusterStatusBadge online={row.original.online} />
      </div>
    ),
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
    id: "services",
    accessorFn: (row) => row.services,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Services</DataTableHeader>;
    },
    sortingFn: "basic",
    cell: ({ row }) => (
      <div className={"flex"}>
        <Badge variant={"gray"} className={"font-normal"}>
          {row.original.services} Service
          {row.original.services === 1 ? "" : "s"}
        </Badge>
      </div>
    ),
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
      searchPlaceholder={"Search by cluster address or type..."}
      paginationPaddingClassName={"px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"}
      noResultsTitle={"No Matching Clusters"}
      noResultsDescription={"Try a different search."}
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
          <DataTableRefreshButton onClick={onRefresh} />
          <DataTableResetFilterButton
            table={table}
            onClick={() => {
              table.setPageIndex(0);
              table.setGlobalFilter("");
            }}
          />
        </>
      )}
    </DataTable>
  );
}
