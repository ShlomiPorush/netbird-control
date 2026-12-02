// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import InlineLink from "@nb/components/InlineLink";
import SquareIcon from "@nb/components/SquareIcon";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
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
import { cn } from "@nb/utils/helpers";
import {
  AlertTriangle,
  ExternalLinkIcon,
  PlusCircle,
  RefreshCcw,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import NetworkRoutesIcon from "@nb/assets/icons/NetworkRoutesIcon";
import { useLocalStorage } from "@nb/hooks/useLocalStorage";
import NetworkModal from "@nb/modules/networks/NetworkModal";
import NetworkActionCell from "@nb/modules/networks/table/NetworkActionCell";
import NetworkNameCell from "@nb/modules/networks/table/NetworkNameCell";
import { NetworkPolicyCell } from "@nb/modules/networks/table/NetworkPolicyCell";
import { NetworkResourceCell } from "@nb/modules/networks/table/NetworkResourceCell";
import NetworkRoutingPeerCell from "@nb/modules/networks/table/NetworkRoutingPeerCell";
import { NetworkCards } from "@/components/networks/NetworkCards";
import {
  conflictCounts,
  deleteNetworkMessage,
  networkHref,
  useNetworkRights,
} from "@/components/networks/networkRules";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useDeleteNetwork } from "@/lib/mutations";
import { useResourceConflicts } from "@/lib/queries";
import type { Network } from "@/lib/types";

export type NetworkRowActions = {
  conflicts: Map<string, number>;
  canEditNetwork: (network: Network) => boolean;
  onEdit: (network: Network) => void;
  onDelete: (network: Network) => void;
};

const ROW_CLICK_IGNORED = new Set<string>(["resources", "routers", "actions"]);

const searchFilter: FilterFn<Network> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  return (
    (row.original.name || "").toLowerCase().includes(query) ||
    (row.original.description || "").toLowerCase().includes(query)
  );
};

export const NetworkTableColumns = (
  actions: NetworkRowActions,
): ColumnDef<Network>[] => [
  {
    id: "name",
    accessorFn: (network) => network.name || network.id,
    header: ({ column }) => (
      <DataTableHeader column={column}>Network</DataTableHeader>
    ),
    sortingFn: "text",
    cell: ({ row }) => (
      <NetworkNameCell
        network={row.original}
        conflicts={actions.conflicts.get(row.original.id) || 0}
      />
    ),
  },
  {
    id: "resources",
    accessorFn: (network) => network.resources || 0,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Resources</DataTableHeader>;
    },
    cell: ({ row }) => <NetworkResourceCell network={row.original} />,
  },
  {
    id: "policies",
    accessorFn: (network) => network.policies || 0,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Policies</DataTableHeader>;
    },
    cell: ({ row }) => <NetworkPolicyCell network={row.original} />,
  },
  {
    id: "routers",
    accessorFn: (network) => network.routingPeers || 0,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Routing Peers</DataTableHeader>;
    },
    cell: ({ row }) => <NetworkRoutingPeerCell network={row.original} />,
  },
  {
    id: "active",
    accessorFn: (network) => (network.routingPeers ?? 0) > 0,
    filterFn: "equals",
  },
  {
    id: "actions",
    accessorKey: "id",
    header: "",
    enableSorting: false,
    meta: { fit: true },
    cell: ({ row }) => {
      const editable = actions.canEditNetwork(row.original);
      return (
        <NetworkActionCell
          network={row.original}
          onEdit={editable ? () => actions.onEdit(row.original) : undefined}
          onDelete={editable ? () => actions.onDelete(row.original) : undefined}
        />
      );
    },
  },
];

type Props = {
  data?: Network[];
  isLoading: boolean;
  loadError?: string;
  headingTarget?: HTMLHeadingElement | null;
  onRefresh: () => void;
};

export default function NetworksTable({
  isLoading,
  data,
  loadError,
  headingTarget,
  onRefresh,
}: Readonly<Props>) {
  const path = useLocation().pathname;
  const navigate = useNavigate();
  const confirm = useConfirm();
  const deleteNetwork = useDeleteNetwork();
  const { canManage, tenantAdmin } = useNetworkRights();
  const conflictsData = useResourceConflicts(canManage).data?.conflicts;
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Network | null>(null);

  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [
      {
        id: "name",
        desc: false,
      },
    ],
  );

  const { mutateAsync: removeNetwork } = deleteNetwork;
  const actions = useMemo<NetworkRowActions>(
    () => ({
      conflicts: conflictCounts(canManage ? conflictsData || [] : []),
      canEditNetwork: (network) =>
        canManage && (!network.managedByApi || tenantAdmin),
      onEdit: setEditing,
      onDelete: async (network) => {
        const ok = await confirm({
          title: "Delete Network?",
          message: deleteNetworkMessage(network),
          confirmText: "Delete Network",
        });
        if (!ok) return;
        try {
          await removeNetwork(network.id);
        } catch (e) {
          await confirm({
            title: "Delete Failed",
            message: (e as Error).message,
            confirmText: "OK",
            danger: false,
          });
        }
      },
    }),
    [canManage, tenantAdmin, conflictsData, confirm, removeNetwork],
  );

  const columns = useMemo(() => NetworkTableColumns(actions), [actions]);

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
        id: "active",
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

  const noNetworks = !data || data.length === 0;
  const addNetworkButton = canManage ? (
    <Button
      variant={"primary"}
      onClick={() => setCreating(true)}
      data-testid={"add-network"}
    >
      <PlusCircle size={16} />
      Add Network
    </Button>
  ) : null;

  return (
    <>
      <NetworkModal
        open={creating}
        setOpen={setCreating}
        onCreated={(id, notice) =>
          navigate(networkHref(id), notice ? { state: { notice } } : undefined)
        }
      />
      <NetworkModal
        open={!!editing}
        setOpen={(open) => {
          if (!open) setEditing(null);
        }}
        network={editing ?? undefined}
      />
      <DataTable
        headingTarget={headingTarget}
        isLoading={isLoading}
        keepFiltersInLocalStorage={false}
        text={"Networks"}
        sorting={sorting}
        setSorting={setSorting}
        columns={columns}
        data={data}
        initialPageSize={25}
        showResetFilterButton={false}
        globalFilterFn={searchFilter}
        searchPlaceholder={"Search by network name or description..."}
        paginationPaddingClassName={"px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"}
        noResultsTitle={"No Networks"}
        noResultsDescription={"No networks match your filters."}
        columnVisibility={{
          active: false,
        }}
        aboveTable={(table) => (
          <TableFilterChips table={table} filters={filterDefs} />
        )}
        onRowClick={(row, cell) => {
          if (ROW_CLICK_IGNORED.has(cell)) return;
          navigate(networkHref(row.original.id));
        }}
        mobileRows={(table) => (
          <NetworkCards table={table} actions={actions} />
        )}
        getStartedCard={
          <GetStartedTest
            icon={
              <SquareIcon
                icon={
                  loadError !== undefined ? (
                    <AlertTriangle size={20} className={"text-nb-gray-200"} />
                  ) : (
                    <NetworkRoutesIcon
                      className={"fill-nb-gray-200"}
                      size={20}
                    />
                  )
                }
                color={"gray"}
                size={"large"}
              />
            }
            title={
              loadError !== undefined
                ? "Couldn't Load Networks"
                : canManage
                  ? "Create New Network"
                  : "No Networks"
            }
            description={
              loadError !== undefined
                ? `The network list couldn't be loaded (${loadError}). Refresh to try again.`
                : canManage
                  ? "It looks like you don't have any networks. Access internal resources in your LANs and VPC by adding a network."
                  : "There are no networks to show."
            }
            button={
              loadError !== undefined ? (
                <Button variant={"primary"} onClick={onRefresh}>
                  <RefreshCcw size={14} />
                  Refresh
                </Button>
              ) : (
                addNetworkButton && (
                  <div className={"gap-x-4 flex items-center justify-center"}>
                    {addNetworkButton}
                  </div>
                )
              )
            }
            learnMore={
              loadError !== undefined ? undefined : (
                <>
                  Learn more about
                  <InlineLink
                    href={"https://docs.netbird.io/how-to/networks"}
                    target={"_blank"}
                  >
                    Networks
                    <ExternalLinkIcon size={12} />
                  </InlineLink>
                </>
              )
            }
          />
        }
        rightSide={() =>
          !noNetworks &&
          addNetworkButton && (
            <div className={cn("gap-x-4 ml-auto flex")}>{addNetworkButton}</div>
          )
        }
      >
        {(table) => (
          <>
            <TableFiltersButton
              table={table}
              filters={filterDefs}
              disabled={noNetworks}
            />
            <DataTableRowsPerPage table={table} disabled={noNetworks} />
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
    </>
  );
}
