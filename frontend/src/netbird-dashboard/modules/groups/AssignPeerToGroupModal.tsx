// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { Checkbox } from "@nb/components/Checkbox";
import { Modal, ModalContent } from "@nb/components/modal/Modal";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import NoResultsCard from "@nb/components/ui/NoResultsCard";
import {
  ColumnDef,
  FilterFn,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import { cn } from "@nb/utils/helpers";
import { useMemo, useState } from "react";
import PeerIcon from "@nb/assets/icons/PeerIcon";
import { DataTable } from "@nb/components/table/DataTable";
import PeerAddressCell from "@nb/modules/peers/PeerAddressCell";
import PeerNameCell from "@nb/modules/peers/PeerNameCell";
import { PeerOSCell } from "@nb/modules/peers/PeerOSCell";
import { AssignCandidateCards } from "@/components/groups/GroupMemberCards";
import { usePeers } from "@/lib/queries";
import type { Peer } from "@/lib/types";

type Props = {
  groupName: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  onAssign: (ids: string[]) => Promise<void>;
  memberIds: Set<string>;
  isSaving: boolean;
  buttonText?: string;
};

export const AssignPeerToGroupModal = ({
  groupName,
  open = false,
  setOpen,
  onAssign,
  memberIds,
  isSaving,
  buttonText,
}: Props) => {
  return (
    <Modal open={open} onOpenChange={setOpen} key={open ? "1" : "0"}>
      {open && (
        <AssignGroupToPeerModalContent
          groupName={groupName}
          onAssign={onAssign}
          memberIds={memberIds}
          isSaving={isSaving}
          buttonText={buttonText}
        />
      )}
    </Modal>
  );
};

type ContentProps = {
  groupName: string;
  onAssign: (ids: string[]) => Promise<void>;
  memberIds: Set<string>;
  isSaving: boolean;
  buttonText?: string;
};

const searchFilter: FilterFn<Peer> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  const peer = row.original;
  return [peer.name, peer.ip, peer.owner_email, peer.os].some((field) =>
    (field || "").toLowerCase().includes(query),
  );
};

export const AssignGroupToPeerModalContent = ({
  groupName,
  onAssign,
  memberIds,
  isSaving,
  buttonText = "Assign Peers",
}: ContentProps) => {
  const { data: peers, isLoading } = usePeers();
  const [selectedRows, setSelectedRows] = useState<RowSelectionState>({});
  const [error, setError] = useState("");
  const [sorting, setSorting] = useState<SortingState>([
    {
      id: "name",
      desc: false,
    },
  ]);

  const data = useMemo(() => {
    return peers?.filter((p) => !memberIds.has(p.id));
  }, [peers, memberIds]);

  const selectedIds = Object.keys(selectedRows).filter(
    (id) => selectedRows[id] && data?.some((p) => p.id === id),
  );

  return (
    <ModalContent
      maxWidthClass={"max-w-4xl"}
      className={cn(data && data.length > 0 ? "pb-0" : "pb-8")}
    >
      <DataTable
        useRowId={true}
        rowSelection={selectedRows}
        setRowSelection={setSelectedRows}
        onRowClick={(row) => row.toggleSelected()}
        text={"Peers"}
        resetRowSelectionOnSearch={false}
        sorting={sorting}
        keepStateInLocalStorage={false}
        setSorting={setSorting}
        columns={PeersTableColumns}
        data={data}
        isLoading={isLoading}
        globalFilterFn={searchFilter}
        showResetFilterButton={false}
        tableCellClassName={"!py-1 scale-[95%]"}
        searchPlaceholder={"Search by name, IP or owner..."}
        searchClassName={"w-full sm:w-[350px]"}
        minimal={false}
        noResultsTitle={"No Peers"}
        noResultsDescription={"No peers match your search."}
        paginationPaddingClassName={"px-4 sm:px-6 md:px-8 py-6 flex-wrap gap-4"}
        mobileRows={(table) => (
          <AssignCandidateCards
            table={table}
            render={(peer) => (
              <div className={"min-w-0"}>
                <div className={"truncate text-sm font-medium text-nb-gray-100"}>
                  {peer.name || "-"}
                </div>
                <div className={"truncate text-xs text-nb-gray-400"}>
                  {[peer.ip, peer.owner_email].filter(Boolean).join(" · ")}
                </div>
              </div>
            )}
          />
        )}
        getStartedCard={
          <NoResultsCard
            className={"mb-8"}
            title={"You don't have any peers to assign"}
            description={`Every peer is already in ${groupName}, or there are no peers yet.`}
            icon={<PeerIcon className={"fill-nb-gray-200"} size={14} />}
          />
        }
        rightSide={() => (
          <div className={"ml-auto flex flex-wrap items-center justify-end gap-x-5 gap-y-2"}>
            {error && (
              <p className={"text-sm !text-red-500"} role={"alert"}>
                {error}
              </p>
            )}
            <div className={"text-sm"}>
              {selectedIds.length > 0 && (
                <div className={"text-nb-gray-200"}>
                  <span className={"text-netbird font-medium"}>
                    {selectedIds.length}
                  </span>{" "}
                  Peer(s) selected
                </div>
              )}
            </div>
            <Button
              variant={"primary"}
              className={"ml-auto"}
              disabled={selectedIds.length === 0 || isSaving}
              onClick={async () => {
                setError("");
                try {
                  await onAssign(selectedIds);
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              {isSaving ? "Assigning..." : buttonText}
            </Button>
          </div>
        )}
      />
    </ModalContent>
  );
};

export const PeersTableColumns: ColumnDef<Peer>[] = [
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
    cell: ({ row }) => {
      return (
        <div className={"min-w-[20px] max-w-[20px]"}>
          <Checkbox
            variant={"tableCell"}
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label="Select row"
          />
        </div>
      );
    },
    enableSorting: false,
  },
  {
    accessorKey: "name",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Name</DataTableHeader>;
    },
    accessorFn: (peer) => peer.name || "",
    sortingFn: "text",
    meta: { minWidth: 280 },
    cell: ({ row }) => (
      <PeerNameCell peer={row.original} linkToPeer={false} fluid={true} />
    ),
  },
  {
    accessorKey: "dns_label",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Address</DataTableHeader>;
    },
    accessorFn: (peer) => peer.dns_label || peer.ip || "",
    meta: { minWidth: 300 },
    cell: ({ row }) => <PeerAddressCell peer={row.original} fluid={true} />,
  },
  {
    accessorKey: "os",
    header: ({ column }) => {
      return <DataTableHeader column={column}>OS</DataTableHeader>;
    },
    accessorFn: (peer) => peer.os || "",
    cell: ({ row }) => <PeerOSCell os={row.original.os || ""} />,
  },
];
