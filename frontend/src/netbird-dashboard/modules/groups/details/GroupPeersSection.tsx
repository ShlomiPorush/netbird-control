// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import { Checkbox } from "@nb/components/Checkbox";
import FullTooltip from "@nb/components/FullTooltip";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import { DataTableMultiSelectPopup } from "@nb/components/table/DataTableMultiSelectPopup";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import NoResults from "@nb/components/ui/NoResults";
import TextWithTooltip from "@nb/components/ui/TextWithTooltip";
import {
  ColumnDef,
  FilterFn,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import { MinusCircle, PlusCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import PeerIcon from "@nb/assets/icons/PeerIcon";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import { AssignPeerToGroupModal } from "@nb/modules/groups/AssignPeerToGroupModal";
import { GroupDetailsRemoveCell } from "@nb/modules/groups/details/GroupDetailsRemoveCell";
import { GroupDetailsTableContainer } from "@nb/modules/groups/details/GroupDetailsTableContainer";
import PeerAddressCell from "@nb/modules/peers/PeerAddressCell";
import PeerLastSeenCell from "@nb/modules/peers/PeerLastSeenCell";
import PeerNameCell from "@nb/modules/peers/PeerNameCell";
import PeerVersionCell from "@nb/modules/peers/PeerVersionCell";
import { GroupPeerCards } from "@/components/groups/GroupMemberCards";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useNetbirdRefresh, useSetGroupPeers } from "@/lib/mutations";
import type { DetailPeer, GroupDetail } from "@/lib/types";

const ROW_CLICK_IGNORED = new Set(["select", "dns_label", "remove_from_group"]);

const searchFilter: FilterFn<DetailPeer> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  const peer = row.original;
  return [peer.name, peer.ip, peer.dns_label, peer.owner_email, peer.os].some(
    (field) => (field || "").toLowerCase().includes(query),
  );
};

const GroupPeersTableColumns = (
  onRemove: (peer: DetailPeer) => void,
  removing: boolean,
): ColumnDef<DetailPeer>[] => [
  {
    id: "select",
    meta: { fit: true },
    header: ({ table }) => (
      <div className={"min-w-[20px] max-w-[20px]"}>
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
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
  },
  {
    accessorKey: "name",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Name</DataTableHeader>;
    },
    meta: { minWidth: 200, className: "group/name-cell" },
    sortingFn: "text",
    cell: ({ row }) => <PeerNameCell peer={row.original} fluid={true} />,
  },
  {
    id: "connected",
    accessorFn: (peer) => !!peer.connected,
  },
  {
    accessorKey: "ip",
    sortingFn: "text",
  },
  {
    accessorKey: "dns_label",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Address</DataTableHeader>;
    },
    meta: { minWidth: 180 },
    accessorFn: (peer) => peer.dns_label || peer.ip || "",
    cell: ({ row }) => <PeerAddressCell peer={row.original} fluid={true} />,
  },
  {
    accessorKey: "os",
    meta: { minWidth: 150 },
    header: ({ column }) => {
      return <DataTableHeader column={column}>OS</DataTableHeader>;
    },
    accessorFn: (peer) => peer.os || "",
    sortingFn: "text",
    cell: ({ row }) => (
      <PeerVersionCell
        version={row.original.version || ""}
        os={row.original.os || ""}
      />
    ),
  },
  {
    accessorKey: "owner_email",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Owner</DataTableHeader>;
    },
    meta: { minWidth: 140 },
    accessorFn: (peer) => peer.owner_email || "",
    sortingFn: "text",
    cell: ({ row }) =>
      row.original.owner_email ? (
        <div className={"text-sm text-nb-gray-300 min-w-0"}>
          <TextWithTooltip text={row.original.owner_email} fluid={true} />
        </div>
      ) : (
        <EmptyRow />
      ),
  },
  {
    accessorKey: "last_seen",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Last seen</DataTableHeader>;
    },
    sortingFn: "datetime",
    cell: ({ row }) => <PeerLastSeenCell peer={row.original} />,
  },
  {
    id: "remove_from_group",
    accessorKey: "id",
    header: "",
    enableSorting: false,
    meta: { fit: true },
    cell: ({ row }) => (
      <GroupDetailsRemoveCell
        disabled={removing}
        onRemove={() => onRemove(row.original)}
      />
    ),
  },
];

type Props = {
  group: GroupDetail;
  canManage: boolean;
};

export const GroupPeersSection = ({ group, canManage }: Props) => {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const setPeers = useSetGroupPeers();
  const saving = useIsMutating({ mutationKey: ["set-group-peers"] }) > 0;
  const reloading = useIsFetching({ queryKey: ["group-detail", group.id] }) > 0;
  const busy = setPeers.isPending || saving || reloading;
  const refresh = useNetbirdRefresh();
  const peers = group.peers;
  const [selectedRows, setSelectedRows] = useState<RowSelectionState>({});
  const [open, setOpen] = useState(false);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "connected", desc: true },
    { id: "last_seen", desc: true },
    { id: "name", desc: false },
  ]);

  const memberIds = useMemo(() => new Set(peers.map((p) => p.id)), [peers]);

  const addPeers = async (ids: string[]) => {
    if (busy) return;
    const current = group.peers.map((p) => p.id);
    await setPeers.mutateAsync({
      id: group.id,
      peers: [...new Set([...current, ...ids])],
    });
    setOpen(false);
  };

  const removePeers = async (toRemove: DetailPeer[]) => {
    if (toRemove.length === 0 || busy) return;
    const label =
      toRemove.length === 1
        ? toRemove[0].name || "Peer"
        : `${toRemove.length} Peers`;
    const choice = await confirm({
      title: `Remove ${label} from Group?`,
      message: `This removes ${
        toRemove.length === 1 ? "this peer" : "these peers"
      } from the group. You can add ${
        toRemove.length === 1 ? "it" : "them"
      } back later.`,
      confirmText: "Remove",
    });
    if (!choice) return;
    const drop = new Set(toRemove.map((p) => p.id));
    try {
      await setPeers.mutateAsync({
        id: group.id,
        peers: group.peers.map((p) => p.id).filter((id) => !drop.has(id)),
      });
      setSelectedRows({});
    } catch (error) {
      await confirm({
        title: "Remove Failed",
        message: (error as Error).message,
        confirmText: "OK",
      });
    }
  };

  const columns = GroupPeersTableColumns(
    (peer) => removePeers([peer]),
    busy,
  );

  return (
    <GroupDetailsTableContainer>
      <DataTable
        wrapperComponent={Card}
        wrapperProps={{
          className: "mt-6 w-full max-md:border-0 max-md:bg-transparent",
        }}
        className={"!block"}
        tableCellClassName={"!px-3"}
        tableHeadClassName={"!px-3"}
        minimal={true}
        inset={false}
        tableClassName={"mt-0"}
        useRowId={true}
        rowSelection={selectedRows}
        setRowSelection={setSelectedRows}
        enableRowSelection={canManage}
        sorting={sorting}
        setSorting={setSorting}
        keepStateInLocalStorage={false}
        text={"Peers"}
        columns={columns}
        data={peers}
        initialPageSize={25}
        globalFilterFn={searchFilter}
        showResetFilterButton={false}
        searchPlaceholder={"Search by name, IP or owner..."}
        noResultsTitle={"No Peers"}
        noResultsDescription={"No peers match your search."}
        paginationPaddingClassName={"px-0 pt-8 flex-wrap gap-4"}
        columnVisibility={{
          select: canManage,
          connected: false,
          ip: false,
          remove_from_group: canManage,
        }}
        onRowClick={(row, cell) => {
          if (ROW_CLICK_IGNORED.has(cell)) return;
          navigate(`/peers/${encodeURIComponent(row.original.id)}`);
        }}
        mobileRows={(table) => (
          <GroupPeerCards
            table={table}
            canManage={canManage}
            removing={busy}
            onRemove={(peer) => removePeers([peer])}
          />
        )}
        getStartedCard={
          <NoResults
            className={"py-4"}
            title={"This group has no assigned peers yet"}
            description={
              canManage
                ? "Assign existing peers to this group to see them listed here."
                : "No peers are assigned here."
            }
            icon={<PeerIcon size={20} className={"fill-nb-gray-300"} />}
          >
            {canManage && (
              <div className={"flex items-center justify-center mt-4 gap-4"}>
                <Button
                  variant={"primary"}
                  size={"sm"}
                  onClick={() => setOpen(true)}
                >
                  <PlusCircle size={16} />
                  Assign Peers
                </Button>
              </div>
            )}
          </NoResults>
        }
        rightSide={(table) => {
          const pageSelection = table
            .getRowModel()
            .rows.filter((row) => row.getIsSelected())
            .map((row) => row.original);
          return (
            <>
              {canManage && (
                <DataTableMultiSelectPopup
                  selectedItems={pageSelection}
                  onCanceled={() => setSelectedRows({})}
                  rightSide={
                    <FullTooltip
                      content={
                        <span className={"text-xs"}>Remove Peers from Group</span>
                      }
                    >
                      <Button
                        variant={"default-outline"}
                        size={"xs"}
                        className={"!h-9 !w-9"}
                        disabled={busy}
                        aria-label={"Remove selected peers from group"}
                        onClick={() => removePeers(pageSelection)}
                      >
                        <MinusCircle size={16} className={"shrink-0"} />
                      </Button>
                    </FullTooltip>
                  }
                />
              )}
              {peers.length > 0 && canManage && (
                <div className={"ml-auto flex items-center"}>
                  <Button
                    variant={"primary"}
                    size={"sm"}
                    onClick={() => setOpen(true)}
                  >
                    <PlusCircle size={16} />
                    Assign Peers
                  </Button>
                </div>
              )}
            </>
          );
        }}
      >
        {(table) => (
          <>
            <DataTableRowsPerPage
              table={table}
              disabled={peers.length === 0}
            />
            <DataTableRefreshButton
              onClick={() => {
                refresh.mutateAsync().catch(() => undefined);
              }}
            />
          </>
        )}
      </DataTable>
      {canManage && (
        <AssignPeerToGroupModal
          groupName={group.name}
          open={open}
          setOpen={setOpen}
          memberIds={memberIds}
          isSaving={busy}
          onAssign={addPeers}
        />
      )}
    </GroupDetailsTableContainer>
  );
};
