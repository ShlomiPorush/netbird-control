// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import {
  TableFilterChips,
  type TableFilterDef,
  TableFiltersButton,
} from "@nb/components/table/TableFilters";
import type {
  ColumnDef,
  ColumnFiltersState,
  OnChangeFn,
  SortingState,
} from "@tanstack/react-table";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import {
  TrafficEventDirection,
  TrafficEventType,
} from "@nb/cloud/traffic-events/interfaces/TrafficEvent";
import { TrafficEventsBytesCell } from "@nb/cloud/traffic-events/table/TrafficEventsBytesCell";
import { TrafficEventsMachineCell } from "@nb/cloud/traffic-events/table/TrafficEventsMachineCell";
import { TrafficEventsPortCell } from "@nb/cloud/traffic-events/table/TrafficEventsPortCell";
import { TrafficEventsReporterCell } from "@nb/cloud/traffic-events/table/TrafficEventsReporterCell";
import { TrafficEventsTextCell } from "@nb/cloud/traffic-events/table/TrafficEventsTextCell";
import {
  TrafficEventCards,
  TrafficRawButton,
} from "@/components/logs/TrafficEventCards";
import { hiddenFilterColumns } from "@/components/proxy/ProxyLogsFilters";
import {
  TRAFFIC_FILTER,
  toggleExpanded,
  type TrafficFlow,
  type TrafficTableRow,
  visibleTrafficRows,
} from "@/lib/trafficEvents";
import type { LogEvent } from "@/lib/types";

export const getTrafficEventTypeText = (
  t: TrafficEventType,
  isP2P: boolean,
  direction: TrafficEventDirection,
) => {
  const name = isP2P ? "P2P" : "Routed";
  const isInbound = direction === TrafficEventDirection.INGRESS;
  const directionText = isInbound ? "(inbound)" : "(outbound)";

  switch (t) {
    case TrafficEventType.CONNECTED:
      return `${name} connection started ${directionText}`;
    case TrafficEventType.BLOCKED:
      return `${name} connection blocked ${directionText}`;
    case TrafficEventType.STOPPED:
      return `${name} connection stopped ${directionText}`;
    default:
      return "Unknown";
  }
};

type ColumnOptions = {
  showRouter: boolean;
  sortable: boolean;
  expanded: ReadonlySet<string>;
  onViewRaw: (row: LogEvent) => void;
  filterColumns: boolean;
};

export const makeTrafficColumns = ({
  showRouter,
  sortable,
  expanded,
  onViewRaw,
  filterColumns,
}: ColumnOptions): ColumnDef<TrafficTableRow>[] => [
  {
    id: "time",
    accessorFn: (row) => row.rows[0]?.timestamp ?? "",
    enableSorting: sortable,
    header: ({ column }) => (
      <DataTableHeader column={column} sorting={sortable}>
        Event
      </DataTableHeader>
    ),
    cell: ({ row }) => (
      <TrafficEventsTextCell
        event={row.original}
        expanded={expanded.has(row.original.id)}
        isSubRow={!!row.original.parentId}
      />
    ),
  },
  {
    id: TRAFFIC_FILTER.source,
    accessorFn: (row) => row.source.address,
    enableSorting: sortable,
    header: ({ column }) => (
      <DataTableHeader column={column} sorting={sortable}>
        Source
      </DataTableHeader>
    ),
    cell: ({ row }) => (
      <TrafficEventsMachineCell event={row.original} isSource={true} />
    ),
  },
  {
    id: TRAFFIC_FILTER.protocol,
    accessorFn: (row) => row.protocol,
    enableSorting: sortable,
    header: ({ column }) => (
      <DataTableHeader column={column} sorting={sortable}>
        Protocol & Port
      </DataTableHeader>
    ),
    cell: ({ row }) => <TrafficEventsPortCell event={row.original} />,
  },
  {
    id: TRAFFIC_FILTER.destination,
    accessorFn: (row) => row.destination.address,
    enableSorting: sortable,
    header: ({ column }) => (
      <DataTableHeader column={column} sorting={sortable}>
        Destination
      </DataTableHeader>
    ),
    cell: ({ row }) => (
      <TrafficEventsMachineCell event={row.original} isSource={false} />
    ),
  },
  {
    id: "traffic",
    accessorFn: (row) => row.tx_bytes,
    enableSorting: false,
    header: ({ column }) => (
      <DataTableHeader column={column} sorting={false}>
        Traffic
      </DataTableHeader>
    ),
    cell: ({ row }) => (
      <div className={"flex items-center justify-between gap-3"}>
        <TrafficEventsBytesCell event={row.original} />
        <TrafficRawButton row={row.original.rows[0]} onViewRaw={onViewRaw} />
      </div>
    ),
  },
  ...(showRouter
    ? [
        {
          id: "router",
          accessorFn: (row: TrafficTableRow) => row.reporterName,
          enableSorting: false,
          header: ({ column }) => (
            <DataTableHeader column={column} sorting={false}>
              Router
            </DataTableHeader>
          ),
          cell: ({ row }) => <TrafficEventsReporterCell event={row.original} />,
        } satisfies ColumnDef<TrafficTableRow>,
      ]
    : []),
  ...(filterColumns
    ? hiddenFilterColumns<TrafficTableRow>([
        TRAFFIC_FILTER.user,
        TRAFFIC_FILTER.pair,
      ])
    : []),
];

const HIDDEN_FILTER_COLUMNS = {
  [TRAFFIC_FILTER.user]: false,
  [TRAFFIC_FILTER.pair]: false,
};

function useFlowExpansion(flows: TrafficFlow[]) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const toggle = useCallback(
    (id: string) => setExpanded((prev) => toggleExpanded(prev, id)),
    [],
  );
  const rows = useMemo(
    () => visibleTrafficRows(flows, expanded),
    [flows, expanded],
  );
  return { expanded, toggle, rows };
}

const rowClassName = (expanded: ReadonlySet<string>) =>
  (row: { original: TrafficTableRow }) => {
    if (row.original.parentId) return "bg-nb-gray-940/60 !border-b-transparent";
    if (expanded.has(row.original.id)) return "!border-b-transparent";
    return "";
  };

type Props = {
  flows: TrafficFlow[];
  isLoading: boolean;
  hasFilters: boolean;
  perPage: number;
  onPerPage: (n: number) => void;
  search: string;
  onSearch: (value: string) => void;
  searchPlaceholder: string;
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;
  columnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: (filters: ColumnFiltersState) => void;
  menuFilters?: TableFilterDef[];
  chipFilters?: TableFilterDef[];
  showRouter?: boolean;
  onViewRaw: (row: LogEvent) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onResetFilters: () => void;
  resetActive: boolean;
  toolbarStart?: ReactNode;
  toolbarEnd?: ReactNode;
  aboveRows?: ReactNode;
  getStartedCard: ReactNode;
  pager: ReactNode;
};

export default function TrafficEventsTable({
  flows,
  isLoading,
  hasFilters,
  perPage,
  onPerPage,
  search,
  onSearch,
  searchPlaceholder,
  sorting,
  onSortingChange,
  columnFilters = [],
  onColumnFiltersChange,
  menuFilters,
  chipFilters,
  showRouter = true,
  onViewRaw,
  onRefresh,
  isRefreshing,
  onResetFilters,
  resetActive,
  toolbarStart,
  toolbarEnd,
  aboveRows,
  getStartedCard,
  pager,
}: Readonly<Props>) {
  const { expanded, toggle, rows } = useFlowExpansion(flows);
  const columns = useMemo(
    () =>
      makeTrafficColumns({
        showRouter,
        sortable: true,
        expanded,
        onViewRaw,
        filterColumns: true,
      }),
    [showRouter, expanded, onViewRaw],
  );

  return (
    <>
      <DataTable
        data={rows}
        className={"!block"}
        isLoading={isLoading}
        inset={false}
        text={"Traffic Events"}
        tableCellClassName={"py-2 px-3"}
        columns={columns}
        sorting={sorting}
        setSorting={onSortingChange as never}
        manualSorting={true}
        manualPagination={true}
        pagination={{ pageIndex: 0, pageSize: perPage }}
        onPaginationChange={(p) => onPerPage(p.pageSize)}
        keepStateInLocalStorage={false}
        keepFiltersInLocalStorage={false}
        paginationPaddingClassName={"hidden"}
        manualFiltering={true}
        globalFilter={search}
        onGlobalFilterChange={onSearch}
        debounceSearch={false}
        manualColumnFiltering={true}
        columnFilters={columnFilters}
        onColumnFiltersChange={onColumnFiltersChange}
        hasServerSideFilters={hasFilters}
        showResetFilterButton={false}
        useRowId={true}
        rowClassName={rowClassName(expanded)}
        onRowClick={(row) => {
          if (row.original.subRows?.length) toggle(row.original.id);
        }}
        columnVisibility={HIDDEN_FILTER_COLUMNS}
        aboveTable={(table) => (
          <>
            {chipFilters && (
              <TableFilterChips table={table} filters={chipFilters} />
            )}
            {aboveRows}
          </>
        )}
        mobileRows={() => (
          <TrafficEventCards
            flows={flows}
            expanded={expanded}
            onToggle={toggle}
            onViewRaw={onViewRaw}
            showRouter={showRouter}
          />
        )}
        searchPlaceholder={searchPlaceholder}
        getStartedCard={getStartedCard}
      >
        {(table) => (
          <>
            {toolbarStart}
            {menuFilters && (
              <TableFiltersButton table={table} filters={menuFilters} />
            )}
            {toolbarEnd}
            <DataTableRowsPerPage table={table} />
            <DataTableRefreshButton
              onClick={onRefresh}
              isRefreshing={isRefreshing}
            />
            <DataTableResetFilterButton
              table={table}
              hasServerSideFilters={resetActive}
              onClick={onResetFilters}
            />
          </>
        )}
      </DataTable>
      {pager}
    </>
  );
}

export function TrafficEventsPairTable({
  flows,
  onViewRaw,
}: {
  flows: TrafficFlow[];
  onViewRaw: (row: LogEvent) => void;
}) {
  const { expanded, toggle, rows } = useFlowExpansion(flows);
  const columns = useMemo(
    () =>
      makeTrafficColumns({
        showRouter: false,
        sortable: false,
        expanded,
        onViewRaw,
        filterColumns: false,
      }),
    [expanded, onViewRaw],
  );

  return (
    <DataTable
      data={rows}
      minimal={true}
      showSearchAndFilters={false}
      inset={true}
      tableClassName={"mt-0"}
      tableCellClassName={"py-1 px-2"}
      text={"Traffic Events"}
      columns={columns}
      manualSorting={true}
      manualPagination={true}
      pagination={{ pageIndex: 0, pageSize: Math.max(1, rows.length) }}
      keepStateInLocalStorage={false}
      keepFiltersInLocalStorage={false}
      paginationPaddingClassName={"hidden"}
      useRowId={true}
      rowClassName={rowClassName(expanded)}
      onRowClick={(row) => {
        if (row.original.subRows?.length) toggle(row.original.id);
      }}
      mobileRows={() => (
        <TrafficEventCards
          flows={flows}
          expanded={expanded}
          onToggle={toggle}
          onViewRaw={onViewRaw}
          showRouter={false}
          nested={true}
        />
      )}
    />
  );
}
