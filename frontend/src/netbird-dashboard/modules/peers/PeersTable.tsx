// Modified by netbird-control on 2026-12-17. See NOTICE.md.
import Button from "@nb/components/Button";
import ButtonGroup from "@nb/components/ButtonGroup";
import { Checkbox } from "@nb/components/Checkbox";
import FullTooltip from "@nb/components/FullTooltip";
import SquareIcon from "@nb/components/SquareIcon";
import { NoPeersGettingStarted } from "@nb/components/NoPeersGettingStarted";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import { DataTableMultiSelectPopup } from "@nb/components/table/DataTableMultiSelectPopup";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import {
  CheckboxListPicker,
  CheckboxOption,
  formatCheckboxChip,
} from "@nb/components/table/filters/CheckboxListPicker";
import {
  formatGroupsChip,
  GroupsPicker,
} from "@nb/components/table/filters/GroupsPicker";
import {
  formatRadioChip,
  RadioPicker,
} from "@nb/components/table/filters/RadioPicker";
import {
  formatStatusChip,
  StatusPicker,
} from "@nb/components/table/filters/StatusPicker";
import {
  formatUsersChip,
  UserOption,
  UsersPicker,
} from "@nb/components/table/filters/UsersPicker";
import {
  TableFilterChips,
  TableFilterDef,
  TableFiltersButton,
} from "@nb/components/table/TableFilters";
import AddPeerDropdown from "@nb/components/ui/AddPeerDropdown";
import MultipleGroups from "@nb/components/ui/MultipleGroups";
import GetStartedTest from "@nb/components/ui/GetStartedTest";
import { NotificationCountBadge } from "@nb/components/ui/NotificationCountBadge";
import {
  ColumnDef,
  FilterFn,
  RowSelectionState,
  SortingState,
  Table,
} from "@tanstack/react-table";
import { uniqBy } from "lodash";
import {
  AlertTriangle,
  RefreshCcw,
  ShieldCheck,
  TagIcon,
  Trash2,
} from "lucide-react";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useLocalStorage } from "@nb/hooks/useLocalStorage";
import PeerActionCell from "@nb/modules/peers/PeerActionCell";
import PeerAddressCell from "@nb/modules/peers/PeerAddressCell";
import PeerLastSeenCell from "@nb/modules/peers/PeerLastSeenCell";
import PeerNameCell from "@nb/modules/peers/PeerNameCell";
import PeerVersionCell from "@nb/modules/peers/PeerVersionCell";
import { BulkTagModal } from "@/components/peers/BulkTagModal";
import { PeerCards } from "@/components/peers/PeerCards";
import {
  assignedGroups,
  groupsOf,
  INACTIVE_OPTIONS,
  isInactive,
  isNonCompliant,
  KIND_META,
  lastSeenSortValue,
  OS_OPTIONS,
  osKindOf,
  PEER_KINDS,
  peerMatchesSearch,
} from "@/components/peers/peerFilters";
import { useConfirm } from "@/contexts/ConfirmContext";
import {
  useBulkDeletePeers,
  useDeletePeer,
  useRevokeBypass,
} from "@/lib/mutations";
import type { Peer, PeerKind } from "@/lib/types";

const searchFilter: FilterFn<Peer> = (row, _columnId, value) =>
  peerMatchesSearch(row.original, String(value ?? ""));

const ROW_CLICK_IGNORED = new Set(["select", "dns_label", "groups", "actions"]);

const KIND_RESET_FILTERS = [
  "connected",
  "os_kind",
  "group_names",
  "non_compliant",
  "force_approved",
];

type PeerRowOptions = {
  linkGroups: boolean;
  actionsFor: (peer: Peer) => ReactNode;
};

const PeerRowContext = createContext<PeerRowOptions>({
  linkGroups: false,
  actionsFor: () => null,
});

function PeerGroupsCell({ peer }: { peer: Peer }) {
  const { linkGroups } = useContext(PeerRowContext);
  return (
    <div
      className={"flex items-center gap-1"}
      onClick={(e) => e.stopPropagation()}
    >
      <MultipleGroups
        groups={assignedGroups(peer.groupRefs)}
        disableRedirect={!linkGroups}
      />
    </div>
  );
}

function PeerActionsCell({ peer }: { peer: Peer }) {
  return useContext(PeerRowContext).actionsFor(peer);
}

const PeersTableColumns: ColumnDef<Peer>[] = [
  {
    id: "select",
    meta: { fit: true },
    header: ({ table }) => (
      <div className={"min-w-[20px] max-w-[20px]"}>
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected()
              ? true
              : table.getIsSomePageRowsSelected()
                ? "indeterminate"
                : false
          }
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Select all"
        />
      </div>
    ),
    cell: ({ row }) => (
      <div className={"min-w-[20px] max-w-[20px]"}>
        <Checkbox
          checked={row.getIsSelected()}
          variant={"tableCell"}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label="Select row"
        />
      </div>
    ),
    enableSorting: false,
    enableHiding: false,
    enableGlobalFilter: false,
  },
  {
    id: "name",
    accessorFn: (peer) => peer.name || "",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Name</DataTableHeader>;
    },
    sortingFn: "text",
    meta: { minWidth: 280, className: "group/name-cell" },
    cell: ({ row }) => <PeerNameCell peer={row.original} fluid={true} />,
  },
  {
    id: "connected",
    accessorFn: (peer) => !!peer.connected,
    filterFn: (row, _id, value) => !!row.original.connected === value,
    enableGlobalFilter: false,
  },
  {
    id: "non_compliant",
    accessorFn: (peer) => isNonCompliant(peer),
    filterFn: (row, _id, value) =>
      !value || isNonCompliant(row.original),
    enableGlobalFilter: false,
  },
  {
    id: "force_approved",
    accessorFn: (peer) => !!peer.force_approved,
    filterFn: (row, _id, value) => !value || !!row.original.force_approved,
    enableGlobalFilter: false,
  },
  {
    id: "os_kind",
    accessorFn: (peer) => osKindOf(peer.os),
    filterFn: (row, _id, value: string[]) =>
      value.includes(osKindOf(row.original.os)),
    enableGlobalFilter: false,
  },
  {
    id: "group_names",
    accessorFn: (peer) => peer.groups ?? [],
    filterFn: (row, _id, value: string[]) =>
      (row.original.groups ?? []).some((g) => value.includes(g)),
    enableGlobalFilter: false,
  },
  {
    id: "tags",
    accessorFn: (peer) => peer.tags ?? [],
    filterFn: (row, _id, value: string[]) =>
      (row.original.tags ?? []).some((t) => value.includes(t)),
    enableGlobalFilter: false,
  },
  {
    id: "inactive",
    accessorFn: (peer) => peer.last_seen ?? "",
    filterFn: (row, _id, value: number) => isInactive(row.original, value),
    enableGlobalFilter: false,
  },
  {
    id: "owner",
    accessorFn: (peer) => (peer.owner_email || "").toLowerCase(),
    filterFn: (row, _id, value: string) =>
      (row.original.owner_email || "").toLowerCase() === value,
    enableGlobalFilter: false,
  },
  {
    id: "dns_label",
    accessorFn: (peer) => peer.dns_label || peer.ip || "",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Address</DataTableHeader>;
    },
    sortingFn: "text",
    // The cell content brings its own hover padding,
    // so the cell padding on the left is trimmed to give the columns more room.
    meta: { minWidth: 300, className: "pl-1" },
    cell: ({ row }) => <PeerAddressCell peer={row.original} fluid={true} />,
    enableGlobalFilter: false,
  },
  {
    accessorFn: (peer) => assignedGroups(peer.groupRefs).length,
    id: "groups",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Groups</DataTableHeader>;
    },
    cell: ({ row }) => <PeerGroupsCell peer={row.original} />,
    enableGlobalFilter: false,
  },
  {
    id: "last_seen",
    accessorFn: (peer) => lastSeenSortValue(peer),
    header: ({ column, table }) => {
      return (
        <DataTableHeader
          column={column}
          onSort={() => {
            const desc = column.getIsSorted() === "desc";
            table.setSorting([{ id: "last_seen", desc: !desc }]);
          }}
        >
          Last seen
        </DataTableHeader>
      );
    },
    sortingFn: "basic",
    cell: ({ row }) => <PeerLastSeenCell peer={row.original} />,
    enableGlobalFilter: false,
  },
  {
    id: "version",
    accessorFn: (peer) => peer.version || "",
    meta: { minWidth: 150 },
    header: ({ column }) => {
      return <DataTableHeader column={column}>Version</DataTableHeader>;
    },
    sortingFn: "alphanumeric",
    cell: ({ row }) => (
      <PeerVersionCell
        version={row.original.version || ""}
        os={row.original.os || ""}
      />
    ),
    enableGlobalFilter: false,
  },
  {
    id: "actions",
    meta: { fit: true },
    header: "",
    enableSorting: false,
    enableGlobalFilter: false,
    cell: ({ row }) => <PeerActionsCell peer={row.original} />,
  },
];

type Props = {
  peers?: Peer[];
  isLoading: boolean;
  loadError?: string;
  kind?: PeerKind;
  onKindChange?: (kind: PeerKind) => void;
  canManage: boolean;
  linkGroups: boolean;
  initialOnline?: boolean;
  onRefresh: () => void;
};

export default function PeersTable({
  peers,
  isLoading,
  loadError,
  kind,
  onKindChange,
  canManage,
  linkGroups,
  initialOnline,
  onRefresh,
}: Readonly<Props>) {
  const path = useLocation().pathname;
  const navigate = useNavigate();
  const confirm = useConfirm();
  const deletePeer = useDeletePeer();
  const bulkDelete = useBulkDeletePeers();
  const revokeBypass = useRevokeBypass();

  // Default sorting state of the table
  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [
      {
        id: "last_seen",
        desc: true,
      },
      {
        id: "name",
        desc: false,
      },
    ],
  );

  const kindFilteredPeers = useMemo(
    () => peers?.filter((p) => !kind || p.kind === kind),
    [peers, kind],
  );

  const nonCompliantCount =
    kindFilteredPeers?.filter(isNonCompliant).length || 0;
  const bypassedCount =
    kindFilteredPeers?.filter((p) => p.force_approved).length || 0;

  const tableGroups = useMemo(
    () =>
      uniqBy(
        (kindFilteredPeers ?? []).flatMap((p) => groupsOf(p.groupRefs)),
        "name",
      ).sort((a, b) => a.name.localeCompare(b.name)),
    [kindFilteredPeers],
  );

  const tagOptions = useMemo<CheckboxOption<string>[]>(() => {
    const tags = new Set<string>();
    kindFilteredPeers?.forEach((p) => p.tags?.forEach((t) => tags.add(t)));
    return [...tags]
      .sort((a, b) => a.localeCompare(b))
      .map((t) => ({ value: t, label: t }));
  }, [kindFilteredPeers]);

  const tableUsers = useMemo<UserOption[]>(() => {
    const map = new Map<string, UserOption>();
    kindFilteredPeers?.forEach((p) => {
      const email = (p.owner_email || "").toLowerCase();
      if (!email || map.has(email)) return;
      map.set(email, {
        id: email,
        name: p.owner_name || p.owner_email || email,
        email,
      });
    });
    return [...map.values()];
  }, [kindFilteredPeers]);

  const osOptions = useMemo<CheckboxOption<string>[]>(() => {
    const present = new Set(kindFilteredPeers?.map((p) => osKindOf(p.os)));
    return OS_OPTIONS.filter((o) => present.has(o.value));
  }, [kindFilteredPeers]);

  const [selectedRows, setSelectedRows] = useState<RowSelectionState>({});
  const [tagging, setTagging] = useState(false);

  const resetSelectedRows = () => {
    if (Object.keys(selectedRows).length > 0) {
      setSelectedRows({});
    }
  };

  // Clear any selection carried over from the previous subset so hidden peers
  // aren't acted on by bulk actions when the kind changes.
  useEffect(() => {
    setSelectedRows({});
  }, [kind]);

  const selectedIds = useMemo(() => {
    const present = new Set(kindFilteredPeers?.map((p) => p.id));
    return Object.keys(selectedRows).filter(
      (id) => selectedRows[id] && present.has(id),
    );
  }, [selectedRows, kindFilteredPeers]);

  const onDeleteOne = async (peer: Peer) => {
    const ok = await confirm({
      title: "Delete peer?",
      message: `"${peer.name || peer.id}" will be removed from NetBird. The device will lose access until re-enrolled. This can't be undone.`,
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      await deletePeer.mutateAsync(peer.id);
    } catch (e) {
      await confirm({
        title: "Delete failed",
        message: (e as Error).message,
        confirmText: "OK",
      });
    }
  };

  const onRevokeBypass = async (peer: Peer) => {
    const ok = await confirm({
      title: "Revoke Bypass",
      message: `Remove the compliance bypass from "${peer.name || peer.dns_label || peer.id}"? The device will be blocked again until it passes the compliance checks.`,
      confirmText: "Revoke Bypass",
    });
    if (!ok) return;
    try {
      await revokeBypass.mutateAsync(peer.id);
    } catch (e) {
      await confirm({
        title: "Failed to remove the bypass",
        message: (e as Error).message,
        confirmText: "OK",
      });
    }
  };

  const onBulkDelete = async () => {
    const ids = selectedIds;
    if (!ids.length) return;
    const plural = ids.length === 1 ? "" : "s";
    const ok = await confirm({
      title: `Delete ${ids.length} peer${plural}?`,
      message: `${ids.length} selected peer${plural} will be removed from NetBird. The device${plural} will lose access until re-enrolled. This can't be undone.`,
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      const res = await bulkDelete.mutateAsync(ids);
      setSelectedRows({});
      if (res?.failed?.length) {
        await confirm({
          title: `${res.failed.length} couldn’t be deleted`,
          message: res.failed.map((f) => `• ${f.error}`).join("\n"),
          confirmText: "OK",
        });
      }
    } catch (e) {
      await confirm({
        title: "Delete failed",
        message: (e as Error).message,
        confirmText: "OK",
      });
    }
  };

  const actionsFor = (peer: Peer) => (
    <PeerActionCell
      peer={peer}
      onRevokeBypass={
        peer.force_approved && (canManage || peer.viewer_owns)
          ? () => onRevokeBypass(peer)
          : undefined
      }
      onDelete={canManage ? () => onDeleteOne(peer) : undefined}
    />
  );


  const filterDefs: TableFilterDef[] = [
    {
      id: "connected",
      label: "Status",
      renderPicker: (p) => (
        <StatusPicker
          value={p.value as boolean | undefined}
          onChange={p.onChange}
          close={p.close}
        />
      ),
      formatChip: (v) => formatStatusChip(v as boolean | undefined),
    },
  ];
  if (osOptions.length > 0) {
    filterDefs.push({
      id: "os_kind",
      label: "OS",
      renderPicker: (p) => (
        <CheckboxListPicker
          value={p.value as string[] | undefined}
          onChange={p.onChange}
          close={p.close}
          options={osOptions}
        />
      ),
      formatChip: (v) =>
        formatCheckboxChip(v as string[] | undefined, OS_OPTIONS, "platforms"),
    });
  }
  if (tableGroups.length > 0) {
    filterDefs.push({
      id: "group_names",
      label: "Groups",
      renderPicker: (p) => (
        <GroupsPicker
          value={p.value as string[] | undefined}
          onChange={p.onChange}
          close={p.close}
          groups={tableGroups}
        />
      ),
      formatChip: (v) => formatGroupsChip(v as string[] | undefined),
    });
  }
  if (tagOptions.length > 0) {
    filterDefs.push({
      id: "tags",
      label: "Tags",
      renderPicker: (p) => (
        <div className={"max-h-[300px] overflow-y-auto"}>
          <CheckboxListPicker
            value={p.value as string[] | undefined}
            onChange={p.onChange}
            close={p.close}
            options={tagOptions}
          />
        </div>
      ),
      formatChip: (v) =>
        formatCheckboxChip(v as string[] | undefined, tagOptions, "tags"),
    });
  }
  filterDefs.push({
    id: "inactive",
    label: "Inactive",
    renderPicker: (p) => (
      <RadioPicker
        value={p.value as number | undefined}
        onChange={p.onChange}
        close={p.close}
        options={INACTIVE_OPTIONS}
      />
    ),
    formatChip: (v) =>
      formatRadioChip(v as number | undefined, INACTIVE_OPTIONS),
  });
  if (tableUsers.length > 0) {
    filterDefs.push({
      id: "owner",
      label: "Owner",
      renderPicker: (p) => (
        <UsersPicker
          value={p.value as string | undefined}
          onChange={p.onChange}
          close={p.close}
          options={tableUsers}
        />
      ),
      formatChip: (v) => formatUsersChip(v as string | undefined, tableUsers),
    });
  }

  const toggleCompliance = (
    table: Table<Peer>,
    column: "non_compliant" | "force_approved",
  ) => {
    table.setPageIndex(0);
    const other =
      column === "non_compliant" ? "force_approved" : "non_compliant";
    const active = table.getColumn(column)?.getFilterValue() === true;
    table.getColumn(other)?.setFilterValue(undefined);
    table.getColumn(column)?.setFilterValue(active ? undefined : true);
    resetSelectedRows();
  };

  const noPeers = (peers?.length ?? 0) === 0;

  return (
    <>
      {canManage && (
        <DataTableMultiSelectPopup
          selectedItems={selectedIds}
          onCanceled={() => setSelectedRows({})}
          rightSide={
            <>
              <Button
                variant={"default-outline"}
                size={"xs"}
                className={"!h-9 !px-3"}
                onClick={() => setTagging(true)}
              >
                <TagIcon size={14} className={"shrink-0"} />
                Add Tags
              </Button>
              <Button
                variant={"danger-outline"}
                size={"xs"}
                className={"!h-9 !px-3"}
                onClick={onBulkDelete}
                disabled={bulkDelete.isPending}
              >
                <Trash2 size={14} className={"shrink-0"} />
                {bulkDelete.isPending
                  ? "Deleting..."
                  : `Delete ${selectedIds.length}`}
              </Button>
            </>
          }
        />
      )}
      {tagging && (
        <BulkTagModal
          ids={selectedIds}
          suggestions={tagOptions.map((t) => t.value)}
          onClose={() => setTagging(false)}
          onDone={() => {
            setTagging(false);
            setSelectedRows({});
          }}
        />
      )}
      <PeerRowContext.Provider value={{ linkGroups, actionsFor }}>
      <DataTable
        id="peers"
        showColumnSettings
        rowSelection={selectedRows}
        setRowSelection={setSelectedRows}
        resetRowSelectionOnFilter={true}
        useRowId={true}
        text={kind === "server" ? "servers" : "devices"}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        paginationPaddingClassName={
          "px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        }
        keepFiltersInLocalStorage={false}
        initialFilters={
          initialOnline === undefined
            ? undefined
            : [{ id: "connected", value: initialOnline }]
        }
        globalFilterFn={searchFilter}
        showResetFilterButton={false}
        columns={PeersTableColumns}
        data={kindFilteredPeers}
        searchPlaceholder={"Search by name, IP, MAC, owner or group..."}
        columnVisibility={{
          select: canManage,
          connected: false,
          non_compliant: false,
          force_approved: false,
          os_kind: false,
          group_names: false,
          tags: false,
          inactive: false,
          owner: false,
        }}
        isLoading={isLoading}
        hasServerSideFilters={!noPeers}
        noResultsTitle={"No Peers"}
        noResultsDescription={"No peers match your filters."}
        getStartedCard={
          loadError !== undefined ? (
            <GetStartedTest
              icon={
                <SquareIcon
                  icon={
                    <AlertTriangle size={20} className={"text-nb-gray-200"} />
                  }
                  color={"gray"}
                  size={"large"}
                />
              }
              title={"Couldn't Load Peers"}
              description={`The peer list couldn't be loaded (${loadError}). Refresh to try again.`}
              button={
                <Button variant={"primary"} onClick={onRefresh}>
                  <RefreshCcw size={14} />
                  Refresh
                </Button>
              }
            />
          ) : (
            <NoPeersGettingStarted showBackground={true} />
          )
        }
        onRowClick={(row, cell) => {
          if (ROW_CLICK_IGNORED.has(cell)) return;
          navigate(`/peers/${encodeURIComponent(row.original.id)}`);
        }}
        rightSide={() => <AddPeerDropdown />}
        aboveTable={(table) => (
          <TableFilterChips table={table} filters={filterDefs} />
        )}
        mobileRows={(table) => (
          <PeerCards
            table={table}
            selectable={canManage}
            linkGroups={linkGroups}
            actions={actionsFor}
          />
        )}
      >
        {(table) => (
          <>
            <TableFiltersButton
              table={table}
              filters={filterDefs}
              disabled={noPeers}
            />

            {kind && onKindChange && (
              <ButtonGroup disabled={isLoading}>
                {PEER_KINDS.map((k, i) => (
                  <ButtonGroup.Button
                    key={k}
                    // Drop the left border so it doesn't stack with the first
                    // button's right border into a doubled divider.
                    className={i > 0 ? "!border-l-0" : undefined}
                    variant={kind === k ? "tertiary" : "secondary"}
                    onClick={() => {
                      if (kind === k) return;
                      table.setPageIndex(0);
                      KIND_RESET_FILTERS.forEach((id) =>
                        table.getColumn(id)?.setFilterValue(undefined),
                      );
                      onKindChange(k);
                    }}
                  >
                    {KIND_META[k].label}
                  </ButtonGroup.Button>
                ))}
              </ButtonGroup>
            )}

            <FullTooltip
              content={
                <div className={"text-xs max-w-xs"}>
                  Peers that failed compliance checks and need attention
                </div>
              }
            >
              <Button
                disabled={noPeers}
                onClick={() => toggleCompliance(table, "non_compliant")}
                variant={
                  table.getColumn("non_compliant")?.getFilterValue() === true
                    ? "tertiary"
                    : "secondary"
                }
              >
                <AlertTriangle size={16} />
                Non-Compliant
                <NotificationCountBadge count={nonCompliantCount} />
              </Button>
            </FullTooltip>

            {bypassedCount > 0 && (
              <FullTooltip
                content={
                  <div className={"text-xs max-w-xs"}>
                    Peers with compliance checks bypassed by an administrator
                  </div>
                }
              >
                <Button
                  disabled={noPeers}
                  onClick={() => toggleCompliance(table, "force_approved")}
                  variant={
                    table.getColumn("force_approved")?.getFilterValue() === true
                      ? "tertiary"
                      : "secondary"
                  }
                >
                  <ShieldCheck size={16} />
                  Bypassed
                  <NotificationCountBadge count={bypassedCount} />
                </Button>
              </FullTooltip>
            )}

            <DataTableRowsPerPage table={table} disabled={noPeers} />

            <DataTableRefreshButton onClick={onRefresh} />

            <DataTableResetFilterButton
              table={table}
              onClick={() => {
                table.setPageIndex(0);
                table.resetColumnFilters(true);
                table.setGlobalFilter("");
                resetSelectedRows();
              }}
            />
          </>
        )}
      </DataTable>
      </PeerRowContext.Provider>
    </>
  );
}
