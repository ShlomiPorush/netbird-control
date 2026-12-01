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
import TeamIcon from "@nb/assets/icons/TeamIcon";
import { DataTable } from "@nb/components/table/DataTable";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import LastTimeRow from "@nb/modules/common-table-rows/LastTimeRow";
import UserNameCell from "@nb/modules/users/table-cells/UserNameCell";
import UserRoleCell from "@nb/modules/users/table-cells/UserRoleCell";
import UserStatusCell from "@nb/modules/users/table-cells/UserStatusCell";
import { AssignCandidateCards } from "@/components/groups/GroupMemberCards";
import { neverLoggedIn, userStatus } from "@/components/users/userRules";
import { useUsers } from "@/lib/queries";
import type { NbUser } from "@/lib/types";

type Props = {
  groupName: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  onAssign: (ids: string[]) => Promise<void>;
  memberIds: Set<string>;
  isSaving: boolean;
  buttonText?: string;
};

export const AssignUserToGroupModal = ({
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
        <AssignUserToGroupModalContent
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

const searchFilter: FilterFn<NbUser> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  const user = row.original;
  return [user.name, user.email, user.role].some((field) =>
    (field || "").toLowerCase().includes(query),
  );
};

export const AssignUserToGroupModalContent = ({
  groupName,
  onAssign,
  memberIds,
  isSaving,
  buttonText = "Assign Users",
}: ContentProps) => {
  const { data: users, isLoading } = useUsers();
  const [selectedRows, setSelectedRows] = useState<RowSelectionState>({});
  const [error, setError] = useState("");
  const [sorting, setSorting] = useState<SortingState>([
    {
      id: "name",
      desc: false,
    },
  ]);

  const data = useMemo(() => {
    return users?.filter((u) => !u.is_service_user && !memberIds.has(u.id));
  }, [users, memberIds]);

  const selectedIds = Object.keys(selectedRows).filter(
    (id) => selectedRows[id] && data?.some((u) => u.id === id),
  );

  return (
    <ModalContent
      maxWidthClass={"max-w-4xl"}
      className={cn(data && data.length > 0 ? "pb-0" : "pb-8")}
      showClose={false}
    >
      <DataTable
        useRowId={true}
        rowSelection={selectedRows}
        setRowSelection={setSelectedRows}
        onRowClick={(row) => row.toggleSelected()}
        text={"Users"}
        resetRowSelectionOnSearch={false}
        sorting={sorting}
        keepStateInLocalStorage={false}
        setSorting={setSorting}
        columns={UsersTableColumns}
        data={data}
        isLoading={isLoading}
        globalFilterFn={searchFilter}
        showResetFilterButton={false}
        tableCellClassName={"!py-1 scale-[95%]"}
        searchPlaceholder={"Search by name, email or role..."}
        searchClassName={"w-full sm:w-[350px]"}
        minimal={false}
        noResultsTitle={"No Users"}
        noResultsDescription={"No users match your search."}
        paginationPaddingClassName={"px-4 sm:px-6 md:px-8 py-6 flex-wrap gap-4"}
        mobileRows={(table) => (
          <AssignCandidateCards
            table={table}
            render={(user) => <UserNameCell user={user} />}
          />
        )}
        getStartedCard={
          <NoResultsCard
            className={"mb-8"}
            title={"You don't have any users to assign"}
            description={`Every user is already in ${groupName}, or there are no users yet.`}
            icon={<TeamIcon className={"fill-nb-gray-200"} size={14} />}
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
                  User(s) selected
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

const UsersTableColumns: ColumnDef<NbUser>[] = [
  {
    id: "select",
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
    accessorFn: (row) => (row.name || "") + " " + (row.email || ""),
    sortingFn: "text",
    cell: ({ row }) => <UserNameCell user={row.original} />,
  },
  {
    accessorKey: "role",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Role</DataTableHeader>;
    },
    accessorFn: (row) => row.role || "",
    sortingFn: "text",
    cell: ({ row }) => <UserRoleCell user={row.original} />,
  },
  {
    id: "status",
    accessorFn: (row) => userStatus(row).label,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Status</DataTableHeader>;
    },
    sortingFn: "text",
    cell: ({ row }) => <UserStatusCell user={row.original} />,
  },
  {
    id: "last_login",
    accessorFn: (row) => (neverLoggedIn(row.last_login) ? "" : row.last_login),
    header: ({ column }) => {
      return <DataTableHeader column={column}>Last Login</DataTableHeader>;
    },
    sortingFn: "text",
    cell: ({ row }) =>
      neverLoggedIn(row.original.last_login) ? (
        <EmptyRow className={"px-3"} />
      ) : (
        <LastTimeRow
          date={row.original.last_login as string}
          text={"Last login on"}
        />
      ),
  },
];
