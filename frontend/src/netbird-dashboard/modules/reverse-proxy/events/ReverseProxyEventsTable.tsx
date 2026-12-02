// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import InlineLink from "@nb/components/InlineLink";
import SquareIcon from "@nb/components/SquareIcon";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import {
  TableFilterChips,
  type TableFilterDef,
  TableFiltersButton,
} from "@nb/components/table/TableFilters";
import GetStartedTest from "@nb/components/ui/GetStartedTest";
import type {
  ColumnDef,
  ColumnFiltersState,
  SortingState,
  Table,
} from "@tanstack/react-table";
import { ExternalLinkIcon } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import ReverseProxyIcon from "@nb/assets/icons/ReverseProxyIcon";
import ReverseProxyEventExpandedRow from "@nb/modules/reverse-proxy/events/ReverseProxyEventExpandedRow";
import { ReverseProxyEventsAuthMethodCell } from "@nb/modules/reverse-proxy/events/ReverseProxyEventsAuthMethodCell";
import { ReverseProxyEventsBytesCell } from "@nb/modules/reverse-proxy/events/ReverseProxyEventsBytesCell";
import { ReverseProxyEventsDurationCell } from "@nb/modules/reverse-proxy/events/ReverseProxyEventsDurationCell";
import { ReverseProxyEventsLocationIpCell } from "@nb/modules/reverse-proxy/events/ReverseProxyEventsLocationIpCell";
import {
  ReverseProxyEventsMethodCell,
  ReverseProxyEventsUrlCell,
} from "@nb/modules/reverse-proxy/events/ReverseProxyEventsRequestCell";
import { ReverseProxyEventsStatusCell } from "@nb/modules/reverse-proxy/events/ReverseProxyEventsStatusCell";
import { ReverseProxyEventsTimeCell } from "@nb/modules/reverse-proxy/events/ReverseProxyEventsTimeCell";
import { ReverseProxyEventsUserCell } from "@nb/modules/reverse-proxy/events/ReverseProxyEventsUserCell";
import {
  HIDDEN_PAIR_COLUMNS,
  hiddenFilterColumns,
} from "@/components/proxy/ProxyLogsFilters";
import { ProxyLogCards } from "@/components/proxy/ProxyLogCells";
import { LOG_FILTER } from "@/lib/proxyPages";
import type { ProxyAccessLog } from "@/lib/types";

const REVERSE_PROXY_EVENTS_DOCS_LINK =
  "https://docs.netbird.io/manage/reverse-proxy/access-logs";

export type EventColumnContext = {
  listenPorts: Map<string, number>;
  countryName: (code: string) => string;
};

export const makeEventsColumns = ({
  listenPorts,
  countryName,
}: EventColumnContext): ColumnDef<ProxyAccessLog>[] => [
  {
    id: "timestamp",
    header: ({ column }) => (
      <DataTableHeader column={column}>Time</DataTableHeader>
    ),
    cell: ({ row }) => (
      <ReverseProxyEventsTimeCell timestamp={row.original.timestamp} />
    ),
    accessorFn: (row) => row.timestamp || "",
    enableGlobalFilter: false,
  },
  {
    id: LOG_FILTER.location,
    accessorFn: (row) => row.source_ip || "",
    header: ({ column }) => (
      <DataTableHeader column={column}>Location / IP</DataTableHeader>
    ),
    cell: ({ row }) => (
      <ReverseProxyEventsLocationIpCell
        event={row.original}
        countryName={countryName}
      />
    ),
  },
  {
    id: LOG_FILTER.method,
    accessorFn: (row) => `${row.host || ""}${row.path || ""}`,
    header: ({ column }) => (
      <DataTableHeader column={column}>Request</DataTableHeader>
    ),
    cell: ({ row }) => (
      <div className={"flex items-baseline gap-3"}>
        <ReverseProxyEventsMethodCell event={row.original} />
        <ReverseProxyEventsUrlCell
          event={row.original}
          listenPort={listenPorts.get(row.original.service_id || "")}
        />
      </div>
    ),
    size: 380,
    maxSize: 420,
  },
  {
    id: "status",
    accessorFn: (row) => Number(row.status_code) || 0,
    header: ({ column }) => (
      <DataTableHeader column={column}>Status</DataTableHeader>
    ),
    cell: ({ row }) => (
      <div className={"flex items-center gap-1"}>
        <ReverseProxyEventsStatusCell event={row.original} />
        <ReverseProxyEventsDurationCell event={row.original} />
      </div>
    ),
  },
  {
    id: "bytes",
    accessorFn: (row) => (row.bytes_download ?? 0) + (row.bytes_upload ?? 0),
    header: ({ column }) => (
      <DataTableHeader column={column}>Bytes</DataTableHeader>
    ),
    cell: ({ row }) => <ReverseProxyEventsBytesCell event={row.original} />,
  },
  {
    id: LOG_FILTER.user,
    accessorFn: (row) => row.userName || row.user_id || "",
    header: ({ column }) => (
      <DataTableHeader column={column}>User</DataTableHeader>
    ),
    cell: ({ row }) => (
      <div className={"flex items-center gap-2"}>
        <ReverseProxyEventsUserCell event={row.original} />
        <ReverseProxyEventsAuthMethodCell event={row.original} compact={true} />
      </div>
    ),
  },
  ...hiddenFilterColumns<ProxyAccessLog>([
    LOG_FILTER.status,
    LOG_FILTER.service,
    LOG_FILTER.anonymous,
  ]),
];

function SyncPageSize({
  table,
  perPage,
  onPerPage,
}: {
  table: Table<ProxyAccessLog>;
  perPage: number;
  onPerPage: (n: number) => void;
}) {
  const size = table.getState().pagination.pageSize;
  useEffect(() => {
    if (size !== perPage) onPerPage(size);
  }, [size, perPage, onPerPage]);
  return null;
}

type Props = {
  logs: ProxyAccessLog[];
  isLoading: boolean;
  hasFilters: boolean;
  perPage: number;
  onPerPage: (n: number) => void;
  search: string;
  onSearch: (value: string) => void;
  columnFilters: ColumnFiltersState;
  onColumnFiltersChange: (filters: ColumnFiltersState) => void;
  menuFilters: TableFilterDef[];
  chipFilters: TableFilterDef[];
  columnContext: EventColumnContext;
  onViewRaw: (event: ProxyAccessLog) => void;
  onRefresh: () => void;
  onResetFilters: () => void;
  toolbarStart: ReactNode;
  pager: ReactNode;
  headingTarget?: HTMLHeadingElement | null;
};

export default function ReverseProxyEventsTable({
  logs,
  isLoading,
  hasFilters,
  perPage,
  onPerPage,
  search,
  onSearch,
  columnFilters,
  onColumnFiltersChange,
  menuFilters,
  chipFilters,
  columnContext,
  onViewRaw,
  onRefresh,
  onResetFilters,
  toolbarStart,
  pager,
  headingTarget,
}: Readonly<Props>) {
  const columns = useMemo(
    () => makeEventsColumns(columnContext),
    [columnContext],
  );

  const [sorting, setSorting] = useState<SortingState>([
    { id: "timestamp", desc: true },
  ]);

  return (
    <>
      <DataTable
        data={logs}
        headingTarget={headingTarget}
        isLoading={isLoading}
        inset={false}
        tableCellClassName={"py-1 px-2"}
        text={"Proxy Events"}
        sorting={sorting}
        setSorting={setSorting}
        columns={columns}
        keepStateInLocalStorage={false}
        keepFiltersInLocalStorage={false}
        initialPageSize={perPage}
        paginationPaddingClassName={"hidden"}
        manualFiltering={true}
        globalFilter={search}
        onGlobalFilterChange={onSearch}
        manualColumnFiltering={true}
        columnFilters={columnFilters}
        onColumnFiltersChange={onColumnFiltersChange}
        hasServerSideFilters={hasFilters}
        showResetFilterButton={false}
        useRowId={true}
        aboveTable={(table) => (
          <TableFilterChips table={table} filters={chipFilters} />
        )}
        columnVisibility={{
          [LOG_FILTER.status]: false,
          ...HIDDEN_PAIR_COLUMNS,
        }}
        renderExpandedRow={(event) => (
          <ReverseProxyEventExpandedRow event={event} onViewRaw={onViewRaw} />
        )}
        mobileRows={(table) => <ProxyLogCards table={table} />}
        searchPlaceholder={"Search by IP, host, path, user..."}
        noResultsTitle={"No Matching Requests"}
        noResultsDescription={"Try different filters."}
        getStartedCard={
          <GetStartedTest
            icon={
              <SquareIcon
                icon={
                  <ReverseProxyIcon className={"text-nb-gray-200"} size={20} />
                }
                color={"gray"}
                size={"large"}
              />
            }
            title={"No Proxy Events Yet"}
            description={
              "No proxy traffic yet. Events appear here once your reverse proxy services start serving requests."
            }
            learnMore={
              <>
                Learn more about
                <InlineLink
                  href={REVERSE_PROXY_EVENTS_DOCS_LINK}
                  target={"_blank"}
                >
                  Proxy Events
                  <ExternalLinkIcon size={12} />
                </InlineLink>
              </>
            }
          />
        }
      >
        {(table) => (
          <>
            <SyncPageSize table={table} perPage={perPage} onPerPage={onPerPage} />
            {toolbarStart}
            <TableFiltersButton table={table} filters={menuFilters} />
            <DataTableRowsPerPage table={table} />
            <DataTableRefreshButton onClick={onRefresh} />
            <DataTableResetFilterButton
              table={table}
              hasServerSideFilters={hasFilters}
              onClick={onResetFilters}
            />
          </>
        )}
      </DataTable>
      {pager}
    </>
  );
}
