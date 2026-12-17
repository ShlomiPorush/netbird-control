// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import ButtonGroup from "@nb/components/ButtonGroup";
import Card from "@nb/components/Card";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import NoResults from "@nb/components/ui/NoResults";
import { ColumnDef, FilterFn, SortingState } from "@tanstack/react-table";
import * as React from "react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import PeerIcon from "@nb/assets/icons/PeerIcon";
import PeerAddressCell from "@nb/modules/peers/PeerAddressCell";
import PeerLastSeenCell from "@nb/modules/peers/PeerLastSeenCell";
import PeerNameCell from "@nb/modules/peers/PeerNameCell";
import PeerVersionCell from "@nb/modules/peers/PeerVersionCell";
import { MinimalPeerCards } from "@/components/users/MinimalPeerCards";
import type { Peer } from "@/lib/types";

type Props = {
  peers?: Peer[];
  isLoading: boolean;
  headingTarget?: HTMLHeadingElement | null;
  getStartedCard?: React.ReactNode;
  onRefresh: () => void;
};

const searchFilter: FilterFn<Peer> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  const peer = row.original;
  return [peer.name, peer.ip, peer.dns_label].some((field) =>
    (field || "").toLowerCase().includes(query),
  );
};

const ROW_CLICK_IGNORED = new Set(["dns_label"]);

const MinimalPeersTableColumns: ColumnDef<Peer>[] = [
  {
    accessorKey: "name",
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
    filterFn: (row, _id, value) =>
      value === undefined || !!row.original.connected === value,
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
    meta: { minWidth: 300 },
    cell: ({ row }) => <PeerAddressCell peer={row.original} fluid={true} />,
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
    accessorKey: "version",
    meta: { minWidth: 150 },
    header: ({ column }) => {
      return <DataTableHeader column={column}>Version</DataTableHeader>;
    },
    sortingFn: "text",
    cell: ({ row }) => (
      <PeerVersionCell
        version={row.original.version || ""}
        os={row.original.os || ""}
      />
    ),
  },
];

export default function MinimalPeersTable({
  peers,
  isLoading,
  headingTarget,
  getStartedCard,
  onRefresh,
}: Props) {
  const navigate = useNavigate();

  // Default sorting state of the table
  const [sorting, setSorting] = useState<SortingState>([
    {
      id: "connected",
      desc: true,
    },
    {
      id: "last_seen",
      desc: true,
    },
    {
      id: "name",
      desc: false,
    },
  ]);

  return (
    <DataTable
      id="user-peers"
      showColumnSettings
      wrapperComponent={Card}
      wrapperProps={{ className: "mt-6 w-full max-md:border-0 max-md:bg-transparent" }}
      headingTarget={headingTarget}
      useRowId={true}
      sorting={sorting}
      setSorting={setSorting}
      onRowClick={(row, cell) => {
        if (ROW_CLICK_IGNORED.has(cell)) return;
        navigate(`/peers/${encodeURIComponent(row.original.id)}`);
      }}
      minimal={true}
      showSearchAndFilters={true}
      inset={false}
      tableClassName={"mt-0"}
      text={"Peers"}
      columns={MinimalPeersTableColumns}
      keepStateInLocalStorage={false}
      data={peers}
      initialPageSize={25}
      globalFilterFn={searchFilter}
      showResetFilterButton={false}
      searchPlaceholder={"Search by name or IP..."}
      isLoading={isLoading}
      noResultsTitle={"No Peers"}
      noResultsDescription={"No peers match your filters."}
      mobileRows={(table) => <MinimalPeerCards table={table} />}
      getStartedCard={
        !getStartedCard ? (
          <NoResults
            className={"py-4"}
            title={"This user has no registered peers"}
            description={
              "Install NetBird and sign in as this user to register peers."
            }
            icon={<PeerIcon size={20} className={"fill-nb-gray-300"} />}
          />
        ) : (
          getStartedCard
        )
      }
      columnVisibility={{
        connected: false,
        ip: false,
      }}
      paginationPaddingClassName={"px-0 pt-8 flex-wrap gap-4"}
    >
      {(table) => (
        <>
          <ButtonGroup disabled={peers?.length == 0}>
            <ButtonGroup.Button
              disabled={peers?.length == 0}
              onClick={() => {
                table.setPageIndex(0);
                table.setColumnFilters([
                  {
                    id: "connected",
                    value: undefined,
                  },
                ]);
              }}
              variant={
                table.getColumn("connected")?.getFilterValue() == undefined
                  ? "tertiary"
                  : "secondary"
              }
            >
              All
            </ButtonGroup.Button>
            <ButtonGroup.Button
              onClick={() => {
                table.setPageIndex(0);
                table.setColumnFilters([
                  {
                    id: "connected",
                    value: true,
                  },
                ]);
              }}
              disabled={peers?.length == 0}
              variant={
                table.getColumn("connected")?.getFilterValue() == true
                  ? "tertiary"
                  : "secondary"
              }
            >
              Online
            </ButtonGroup.Button>
            <ButtonGroup.Button
              onClick={() => {
                table.setPageIndex(0);
                table.setColumnFilters([
                  {
                    id: "connected",
                    value: false,
                  },
                ]);
              }}
              disabled={peers?.length == 0}
              variant={
                table.getColumn("connected")?.getFilterValue() == false
                  ? "tertiary"
                  : "secondary"
              }
            >
              Offline
            </ButtonGroup.Button>
          </ButtonGroup>

          <DataTableRowsPerPage table={table} disabled={peers?.length == 0} />

          <DataTableRefreshButton onClick={onRefresh} />
        </>
      )}
    </DataTable>
  );
}
