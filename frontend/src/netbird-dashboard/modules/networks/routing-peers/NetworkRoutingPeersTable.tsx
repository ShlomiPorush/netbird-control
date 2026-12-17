// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import {
  ENABLED_COLUMN_ID,
  fadeDisabledRowCells,
} from "@nb/components/table/disabledRowCells";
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
import NoResults from "@nb/components/ui/NoResults";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import { cn } from "@nb/utils/helpers";
import { PlusCircle } from "lucide-react";
import { useMemo, useState } from "react";
import PeerIcon from "@nb/assets/icons/PeerIcon";
import {
  NetworkRoutingPeerName,
  RouterLookups,
  routerTarget,
} from "@nb/modules/networks/routing-peers/NetworkRoutingPeerName";
import { RoutingPeersActionCell } from "@nb/modules/networks/routing-peers/RoutingPeersActionCell";
import RouteMetricCell from "@nb/modules/routes/RouteMetricCell";
import { RouterCards } from "@/components/networks/RouterCards";
import type { Router } from "@/lib/types";

export type RouterRow = Router & { search: string };

export type RouterRowActions = {
  lookups: RouterLookups;
  onRemove?: (router: Router) => void;
};

export function RouterStatus({ enabled }: { enabled?: boolean }) {
  const active = enabled !== false;
  return (
    <div className={"flex items-center gap-2 text-sm text-nb-gray-300"}>
      <span
        className={cn(
          "h-2 w-2 rounded-full shrink-0",
          active ? "bg-green-500" : "bg-nb-gray-700",
        )}
      />
      {active ? "Active" : "Inactive"}
    </div>
  );
}

export function MasqueradeBadge({ on }: { on?: boolean }) {
  return (
    <Badge variant={on ? "green" : "gray"} className={"w-fit"}>
      {on ? "On" : "Off"}
    </Badge>
  );
}

const routerColumns = (
  actions: RouterRowActions,
): ColumnDef<RouterRow>[] => [
  {
    id: "name",
    accessorFn: (router) => routerTarget(router),
    header: ({ column }) => {
      return <DataTableHeader column={column}>Peer</DataTableHeader>;
    },
    sortingFn: "text",
    meta: { minWidth: 280, className: "group/name-cell" },
    cell: ({ row }) => (
      <NetworkRoutingPeerName
        router={row.original}
        lookups={actions.lookups}
        fluid={true}
      />
    ),
  },
  {
    id: ENABLED_COLUMN_ID,
    accessorFn: (router) => router.enabled !== false,
    meta: { fit: true },
    header: ({ column }) => {
      return <DataTableHeader column={column}>Active</DataTableHeader>;
    },
    cell: ({ row }) => <RouterStatus enabled={row.original.enabled} />,
  },
  {
    id: "metric",
    accessorFn: (router) =>
      typeof router.metric === "number" ? router.metric : Number.MAX_SAFE_INTEGER,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Metric</DataTableHeader>;
    },
    cell: ({ row }) =>
      typeof row.original.metric === "number" ? (
        <RouteMetricCell metric={row.original.metric} useHoverStyle={false} />
      ) : (
        <span className={"text-nb-gray-400"}>-</span>
      ),
  },
  {
    id: "masquerade",
    accessorFn: (router) => !!router.masquerade,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Masquerade</DataTableHeader>;
    },
    cell: ({ row }) => <MasqueradeBadge on={row.original.masquerade} />,
  },
  {
    id: "actions",
    accessorKey: "id",
    header: "",
    enableSorting: false,
    meta: { fit: true },
    cell: ({ row }) =>
      actions.onRemove && row.original.id ? (
        <RoutingPeersActionCell
          onRemove={() => actions.onRemove?.(row.original)}
        />
      ) : null,
  },
  {
    id: "search",
    accessorKey: "search",
    header: "",
    filterFn: "fuzzy",
  },
];

type Props = {
  routers: RouterRow[];
  actions: RouterRowActions;
  onAdd?: () => void;
};

export default function NetworkRoutingPeersTable({
  routers,
  actions,
  onAdd,
}: Readonly<Props>) {
  const [sorting, setSorting] = useState<SortingState>([
    {
      id: "metric",
      desc: false,
    },
  ]);

  const columns = useMemo(() => routerColumns(actions), [actions]);

  const statusOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All", dotClass: "bg-nb-gray-500" },
      { value: true, label: "Active", dotClass: "bg-green-500" },
      { value: false, label: "Inactive", dotClass: "bg-nb-gray-700" },
    ],
    [],
  );

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      {
        id: ENABLED_COLUMN_ID,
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
    ],
    [statusOptions],
  );

  return (
    <DataTable
      id="network-routing-peers"
      showColumnSettings
      wrapperComponent={Card}
      wrapperProps={{ className: "mt-6 pb-2 w-full" }}
      sorting={sorting}
      setSorting={setSorting}
      minimal={true}
      showSearchAndFilters={true}
      inset={false}
      tableClassName={"mt-0"}
      text={"Routing Peers"}
      columns={columns}
      keepStateInLocalStorage={false}
      keepFiltersInLocalStorage={false}
      initialPageSize={25}
      showResetFilterButton={false}
      aboveTable={(table) => (
        <TableFilterChips table={table} filters={filterDefs} />
      )}
      data={routers}
      searchPlaceholder={"Search by peer name, group name..."}
      getStartedCard={
        <NoResults
          className={"py-4"}
          title={"No Routing Peers"}
          description={
            onAdd
              ? "Add a peer or peer group so this network can route traffic."
              : "This network has no routing peers."
          }
          icon={<PeerIcon size={18} className={"fill-nb-gray-400"} />}
        />
      }
      noResultsTitle={"No Routing Peers Match"}
      noResultsDescription={"No routing peers match your search or filters."}
      columnVisibility={{ search: false }}
      cellClassName={fadeDisabledRowCells}
      paginationPaddingClassName={"px-0 pt-8"}
      mobileRows={(table) => <RouterCards table={table} actions={actions} />}
      rightSide={() =>
        onAdd && (
          <Button
            variant={"primary"}
            className={"ml-auto"}
            onClick={onAdd}
            data-testid={"add-routing-peer"}
          >
            <PlusCircle size={16} />
            Add Routing Peer
          </Button>
        )
      }
    >
      {(table) => (
        <>
          <TableFiltersButton
            table={table}
            filters={filterDefs}
            disabled={routers.length == 0}
          />
          <DataTableRowsPerPage table={table} disabled={routers.length == 0} />
          <DataTableResetFilterButton
            table={table}
            onClick={() => {
              table.setPageIndex(0);
              table.resetColumnFilters();
              table.resetGlobalFilter();
            }}
          />
        </>
      )}
    </DataTable>
  );
}
