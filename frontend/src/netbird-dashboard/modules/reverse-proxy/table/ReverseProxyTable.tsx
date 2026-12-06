// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import SquareIcon from "@nb/components/SquareIcon";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import {
  CheckboxListPicker,
  CheckboxOption,
  formatCheckboxChip,
} from "@nb/components/table/filters/CheckboxListPicker";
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
import { Container, PlusCircle } from "lucide-react";
import { useMemo, useState } from "react";
import ReverseProxyIcon from "@nb/assets/icons/ReverseProxyIcon";
import ReverseProxyActionCell, {
  type ReverseProxyRowActions,
} from "@nb/modules/reverse-proxy/table/ReverseProxyActionCell";
import ReverseProxyAccessControlCell from "@nb/modules/reverse-proxy/table/ReverseProxyAccessControlCell";
import ReverseProxyAuthCell from "@nb/modules/reverse-proxy/table/ReverseProxyAuthCell";
import ReverseProxyNameCell, {
  hasExpandableTargets,
} from "@nb/modules/reverse-proxy/table/ReverseProxyNameCell";
import ReverseProxyTargetsCell from "@nb/modules/reverse-proxy/table/ReverseProxyTargetsCell";
import ReverseProxyTargetsTable from "@nb/modules/reverse-proxy/targets/ReverseProxyTargetsTable";
import {
  ReverseProxyTypeCell,
  serviceMode,
} from "@nb/modules/reverse-proxy/table/ReverseProxyTypeCell";
import {
  ServiceCards,
  ServiceStatusBadge,
  ServiceTrafficCell,
} from "@/components/proxy/ServiceCells";
import { serviceMatches, serviceStatus } from "@/lib/proxyPages";
import type {
  ProxyCluster,
  ProxyService,
  ProxyServiceStats,
} from "@/lib/types";

const searchFilter: FilterFn<ProxyService> = (row, _columnId, value) =>
  serviceMatches(row.original, String(value ?? ""));

const STATUS_ORDER: Record<string, number> = {
  Error: 0,
  "Tunnel Not Created": 1,
  "Setting Up Service…": 2,
  "Issuing Certificate…": 3,
  Active: 4,
  Disabled: 5,
};

const columnsFor = (
  clusters: ProxyCluster[],
  statsById: Map<string, ProxyServiceStats>,
  actions: ReverseProxyRowActions,
): ColumnDef<ProxyService>[] => [
  {
    id: "domain",
    accessorFn: (row) => (row.domain || row.name || "").toLowerCase(),
    header: ({ column }) => {
      return <DataTableHeader column={column}>Domain</DataTableHeader>;
    },
    sortingFn: "text",
    meta: { minWidth: 270 },
    cell: ({ row }) => (
      <ReverseProxyNameCell
        reverseProxy={row.original}
        clusters={clusters}
        fluid={true}
      />
    ),
  },
  {
    id: "mode",
    accessorFn: (row) => serviceMode(row),
    header: ({ column }) => {
      return <DataTableHeader column={column}>Type</DataTableHeader>;
    },
    sortingFn: "text",
    cell: ({ row }) => <ReverseProxyTypeCell reverseProxy={row.original} />,
    filterFn: "arrIncludesSomeExact",
  },
  {
    id: "enabled",
    accessorFn: (row) => row.enabled !== false,
    filterFn: "equals",
  },
  {
    id: "targets",
    accessorFn: (row) => row.targets ?? 0,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Target(s)</DataTableHeader>;
    },
    cell: ({ row }) => <ReverseProxyTargetsCell reverseProxy={row.original} />,
  },
  {
    id: "auth_and_access",
    accessorFn: (row) => (row.authCount ?? 0) * 100 + (row.aclCount ?? 0),
    header: ({ column }) => {
      return (
        <DataTableHeader column={column}>Auth &amp; Access</DataTableHeader>
      );
    },
    cell: ({ row }) => (
      <div className={"flex items-center gap-2"}>
        <ReverseProxyAuthCell
          reverseProxy={row.original}
          onConfigure={() => actions.onEdit(row.original, "auth")}
        />
        <ReverseProxyAccessControlCell
          reverseProxy={row.original}
          onConfigure={() => actions.onEdit(row.original, "access-control")}
        />
      </div>
    ),
  },
  {
    id: "traffic",
    accessorFn: (row) => statsById.get(row.id)?.requests ?? 0,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Traffic</DataTableHeader>;
    },
    cell: ({ row }) => (
      <ServiceTrafficCell stats={statsById.get(row.original.id)} />
    ),
  },
  {
    id: "status",
    accessorFn: (row) => STATUS_ORDER[serviceStatus(row).label] ?? 9,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Status</DataTableHeader>;
    },
    cell: ({ row }) => <ServiceStatusBadge service={row.original} />,
  },
  {
    id: "actions",
    accessorKey: "id",
    header: "",
    enableSorting: false,
    meta: { fit: true },
    cell: ({ row }) => (
      <ReverseProxyActionCell reverseProxy={row.original} actions={actions} />
    ),
  },
];

type Props = {
  services: ProxyService[];
  clusters: ProxyCluster[];
  statsById: Map<string, ProxyServiceStats>;
  isLoading: boolean;
  actions: ReverseProxyRowActions;
  onAdd: () => void;
  onExpose: () => void;
  onRefresh: () => void;
  headingTarget?: HTMLHeadingElement | null;
};

export default function ReverseProxyTable({
  services,
  clusters,
  statsById,
  isLoading,
  actions,
  onAdd,
  onExpose,
  onRefresh,
  headingTarget,
}: Readonly<Props>) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "domain", desc: false },
  ]);

  const columns = useMemo(
    () => columnsFor(clusters, statsById, actions),
    [clusters, statsById, actions],
  );

  const statusOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All", dotClass: "bg-nb-gray-500" },
      { value: true, label: "Active", dotClass: "bg-green-500" },
      { value: false, label: "Inactive", dotClass: "bg-nb-gray-700" },
    ],
    [],
  );

  const typeOptions = useMemo<CheckboxOption<string>[]>(
    () => [
      { value: "http", label: "HTTPS" },
      { value: "tls", label: "TLS Passthrough" },
      { value: "tcp", label: "TCP" },
      { value: "udp", label: "UDP" },
    ],
    [],
  );

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      {
        id: "enabled",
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
        id: "mode",
        label: "Type",
        renderPicker: (p) => (
          <CheckboxListPicker
            value={p.value as string[] | undefined}
            onChange={p.onChange}
            close={p.close}
            options={typeOptions}
          />
        ),
        formatChip: (v) =>
          formatCheckboxChip(v as string[] | undefined, typeOptions, "types"),
      },
    ],
    [statusOptions, typeOptions],
  );

  const noServices = services.length === 0;
  const clustersOnline = clusters.filter((c) => c.online).length;

  const addButton = (
    <Button variant={"primary"} onClick={onAdd} data-testid={"add-service"}>
      <PlusCircle size={16} />
      Add Service
    </Button>
  );
  const exposeButton = (
    <Button
      variant={"secondary"}
      onClick={onExpose}
      title={"Routing peer + domain resource + service, in one step"}
      data-testid={"expose-docker"}
    >
      <Container size={16} />
      Expose Docker Container
    </Button>
  );

  return (
    <DataTable
      headingTarget={headingTarget}
      isLoading={isLoading}
      inset={false}
      text={"Services"}
      keepStateInLocalStorage={false}
      keepFiltersInLocalStorage={false}
      sorting={sorting}
      setSorting={setSorting}
      columns={columns}
      data={services}
      useRowId={true}
      initialPageSize={25}
      showResetFilterButton={false}
      globalFilterFn={searchFilter}
      searchPlaceholder={"Search by URL, domain, or target..."}
      paginationPaddingClassName={"px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"}
      noResultsTitle={"No Matching Services"}
      noResultsDescription={"Try a different search."}
      rowClassName={(row) => (row.original.enabled ? "" : "opacity-50")}
      aboveTable={(table) => (
        <TableFilterChips table={table} filters={filterDefs} />
      )}
      columnVisibility={{ enabled: false }}
      tableCellClassName={"h-[80px]"}
      mobileRows={(table) => (
        <ServiceCards
          table={table}
          actions={actions}
          clusters={clusters}
          statsById={statsById}
        />
      )}
      renderExpandedRow={(reverseProxy) => {
        if (!hasExpandableTargets(reverseProxy)) return;
        return (
          <>
            <ReverseProxyTargetsTable reverseProxy={reverseProxy} />
            <div className={"h-2 w-full bg-nb-gray-960"}></div>
          </>
        );
      }}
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
          title={"No Services Yet"}
          description={
            "Expose your internal services securely through NetBird's reverse proxy with automatic TLS - start with Add Service or the Docker wizard."
          }
          button={
            <div className={"flex flex-wrap gap-3 items-center justify-center"}>
              {exposeButton}
              {addButton}
            </div>
          }
        />
      }
      rightSide={() =>
        !noServices && (
          <div className={"flex flex-wrap gap-3 items-center ml-auto"}>
            {clusters.length > 0 && (
              <span
                className={"text-[0.8rem] text-nb-gray-500 hidden lg:inline"}
                data-testid={"clusters-online"}
              >
                {clustersOnline} cluster{clustersOnline === 1 ? "" : "s"} online
              </span>
            )}
            {exposeButton}
            {addButton}
          </div>
        )
      }
    >
      {(table) => (
        <>
          <TableFiltersButton
            table={table}
            filters={filterDefs}
            disabled={noServices}
          />
          <DataTableRowsPerPage table={table} disabled={noServices} />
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
