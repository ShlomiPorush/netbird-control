// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import { useState } from "react";
import type { ProxyService } from "@/lib/types";
import ReverseProxyArrowCell from "@nb/modules/reverse-proxy/table/ReverseProxyArrowCell";
import ReverseProxyDestinationCell from "@nb/modules/reverse-proxy/table/ReverseProxyDestinationCell";
import {
  type ReverseProxyTargetDetail,
  ReverseProxyTargetProvider,
} from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetContext";
import { ReverseProxyTargetDevice } from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetDevice";
import { ReverseProxyTargetPath } from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetPath";

const ReverseProxyTargetColumns: ColumnDef<ReverseProxyTargetDetail>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Resource</DataTableHeader>;
    },
    cell: ({ row }) => <ReverseProxyTargetDevice target={row.original} />,
  },
  {
    accessorKey: "path",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Location</DataTableHeader>;
    },
    cell: ({ row }) => <ReverseProxyTargetPath target={row.original} />,
  },
  {
    id: "arrow",
    header: "",
    cell: ({ row }) => (
      <ReverseProxyArrowCell disabled={!row.original.enabled} />
    ),
  },
  {
    accessorKey: "destination",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Destination</DataTableHeader>;
    },
    cell: ({ row }) => <ReverseProxyDestinationCell target={row.original} />,
  },
  {
    accessorKey: "enabled",
    enableSorting: false,
    header: ({ column }) => {
      return (
        <DataTableHeader column={column} sorting={false}>
          Active
        </DataTableHeader>
      );
    },
    cell: ({ row }) => (
      <Badge
        variant={row.original.enabled ? "green" : "gray"}
        className={"font-normal"}
      >
        {row.original.enabled ? "On" : "Off"}
      </Badge>
    ),
  },
];

type Props = {
  reverseProxy: ProxyService;
};

export default function ReverseProxyTargetsTable({ reverseProxy }: Props) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const targets = reverseProxy.targetsDetail ?? [];

  return (
    <ReverseProxyTargetProvider value={reverseProxy}>
      <DataTable
        uniqueKey={reverseProxy.id}
        keepStateInLocalStorage={false}
        tableClassName={"mt-0"}
        minimal={true}
        showSearchAndFilters={false}
        rowClassName={"last:pb-10"}
        tableCellClassName={"py-0"}
        className={"bg-nb-gray-960 py-2"}
        inset={true}
        text={"Targets"}
        initialPageSize={Math.max(1, targets.length)}
        manualPagination={true}
        sorting={sorting}
        columnVisibility={{}}
        setSorting={setSorting}
        columns={ReverseProxyTargetColumns}
        data={targets}
      />
    </ReverseProxyTargetProvider>
  );
}
