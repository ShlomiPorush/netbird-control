// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import CopyToClipboardText from "@nb/components/CopyToClipboardText";
import SquareIcon from "@nb/components/SquareIcon";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import GetStartedTest from "@nb/components/ui/GetStartedTest";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import type { ColumnDef, FilterFn, SortingState } from "@tanstack/react-table";
import { AlertTriangle, GlobeIcon, RefreshCcw } from "lucide-react";
import { useState } from "react";
import CustomDomainClusterCell from "@nb/modules/reverse-proxy/domain/CustomDomainClusterCell";
import {
  DomainCards,
  DomainStatusBadge,
} from "@/components/proxy/ProxyInfraCards";
import type { ProxyDomain } from "@/lib/types";

const searchFilter: FilterFn<ProxyDomain> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  return (
    (row.original.domain || "").toLowerCase().includes(query) ||
    (row.original.cluster || "").toLowerCase().includes(query) ||
    (row.original.type || "").toLowerCase().includes(query)
  );
};

const CustomDomainsColumns: ColumnDef<ProxyDomain>[] = [
  {
    accessorKey: "domain",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Domain</DataTableHeader>;
    },
    sortingFn: "text",
    meta: { minWidth: 240 },
    cell: ({ row }) => (
      <div className={"flex flex-col min-w-0 ml-2"}>
        <CopyToClipboardText className={"min-w-0"}>
          <TextWithTooltip
            text={row.original.domain}
            className={"font-medium"}
            fluid={true}
          />
        </CopyToClipboardText>
        {row.original.requireSubdomain && (
          <span className={"text-[0.74rem] text-nb-gray-400"}>
            Subdomains Only
          </span>
        )}
      </div>
    ),
  },
  {
    accessorKey: "type",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Type</DataTableHeader>;
    },
    cell: ({ row }) => (
      <div className={"flex"}>
        <Badge
          variant={row.original.type === "custom" ? "blue-darker" : "gray"}
          className={"font-normal"}
        >
          {row.original.type === "custom" ? "Custom" : "Free"}
        </Badge>
      </div>
    ),
  },
  {
    id: "validated",
    accessorFn: (row) => (row.validated ? 1 : 0),
    header: ({ column }) => {
      return <DataTableHeader column={column}>Status</DataTableHeader>;
    },
    cell: ({ row }) => (
      <div className={"flex"}>
        <DomainStatusBadge validated={row.original.validated} />
      </div>
    ),
  },
  {
    id: "cluster",
    accessorFn: (row) => row.cluster || "",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Cluster</DataTableHeader>;
    },
    meta: { minWidth: 160 },
    cell: ({ row }) => <CustomDomainClusterCell domain={row.original} />,
  },
];

type Props = {
  domains: ProxyDomain[];
  isLoading: boolean;
  loadError?: string;
  onRefresh: () => void;
  headingTarget?: HTMLHeadingElement | null;
};

export default function CustomDomainsTable({
  domains,
  isLoading,
  loadError,
  onRefresh,
  headingTarget,
}: Readonly<Props>) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "domain", desc: false },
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
      text={"Domains"}
      sorting={sorting}
      setSorting={setSorting}
      columns={CustomDomainsColumns}
      data={domains}
      globalFilterFn={searchFilter}
      searchPlaceholder={"Search by domain or cluster..."}
      paginationPaddingClassName={"px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"}
      noResultsTitle={"No Matching Domains"}
      noResultsDescription={"Try a different search."}
      mobileRows={(table) => <DomainCards table={table} />}
      getStartedCard={
        <GetStartedTest
          icon={
            <SquareIcon
              icon={
                loadError !== undefined ? (
                  <AlertTriangle size={20} className={"text-nb-gray-200"} />
                ) : (
                  <GlobeIcon size={20} className={"text-nb-gray-200"} />
                )
              }
              color={"gray"}
              size={"large"}
            />
          }
          title={
            loadError !== undefined ? "Couldn't Load Domains" : "No Domains"
          }
          description={
            loadError !== undefined
              ? loadError
              : "No domain bases available - connect a proxy cluster or add a custom domain in NetBird."
          }
          button={
            loadError !== undefined ? (
              <Button variant={"primary"} onClick={onRefresh}>
                <RefreshCcw size={14} />
                Retry
              </Button>
            ) : undefined
          }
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
