// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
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
import {
  ColumnDef,
  FilterFn,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import { MinusCircle, PlusCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import TeamIcon from "@nb/assets/icons/TeamIcon";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import LastTimeRow from "@nb/modules/common-table-rows/LastTimeRow";
import { AssignUserToGroupModal } from "@nb/modules/groups/AssignUserToGroupModal";
import { GroupDetailsRemoveCell } from "@nb/modules/groups/details/GroupDetailsRemoveCell";
import { GroupDetailsTableContainer } from "@nb/modules/groups/details/GroupDetailsTableContainer";
import UserNameCell from "@nb/modules/users/table-cells/UserNameCell";
import UserRoleCell from "@nb/modules/users/table-cells/UserRoleCell";
import UserStatusCell from "@nb/modules/users/table-cells/UserStatusCell";
import { FailureList } from "@/components/groups/FailureList";
import { GroupUserCards } from "@/components/groups/GroupMemberCards";
import { neverLoggedIn, userStatus } from "@/components/users/userRules";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useAssignGroupUsers, useNetbirdRefresh } from "@/lib/mutations";
import type { GroupDetail, GroupMemberUser } from "@/lib/types";

const ROW_CLICK_IGNORED = new Set(["select", "status", "remove_from_group"]);

const searchFilter: FilterFn<GroupMemberUser> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  const user = row.original;
  return [user.name, user.email, user.role].some((field) =>
    (field || "").toLowerCase().includes(query),
  );
};

function userCountLabel(count: number) {
  return `${count} User${count === 1 ? "" : "s"}`;
}

const GroupUsersTableColumns = (
  onRemove: (user: GroupMemberUser) => void,
  removing: boolean,
): ColumnDef<GroupMemberUser>[] => [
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
    accessorFn: (row) => row.name || row.email || "",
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
    id: "is_blocked",
    accessorFn: (row) => (row.is_blocked ? 1 : 0),
    header: ({ column }) => {
      return <DataTableHeader column={column}>Block User</DataTableHeader>;
    },
    sortingFn: "basic",
    cell: ({ row }) =>
      row.original.is_blocked ? (
        <Badge variant={"red"}>Blocked</Badge>
      ) : (
        <EmptyRow />
      ),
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
  {
    id: "remove_from_group",
    accessorKey: "id",
    header: "",
    enableSorting: false,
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

export const GroupUsersSection = ({ group, canManage }: Props) => {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const assign = useAssignGroupUsers();
  const refresh = useNetbirdRefresh();
  const users = group.users;
  const [selectedRows, setSelectedRows] = useState<RowSelectionState>({});
  const [open, setOpen] = useState(false);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "name", desc: false },
  ]);

  const memberIds = useMemo(() => new Set(users.map((u) => u.id)), [users]);

  const addUsers = async (ids: string[]) => {
    try {
      const result = await assign.mutateAsync({ id: group.id, add: ids });
      setOpen(false);
      if (result.failed?.length) {
        await confirm({
          title: "Some Users Were Not Assigned",
          message: <FailureList failed={result.failed} />,
          confirmText: "OK",
        });
      }
    } catch (error) {
      await confirm({
        title: "Assign Failed",
        message: (error as Error).message,
        confirmText: "OK",
      });
    }
  };

  const removeUsers = async (toRemove: GroupMemberUser[]) => {
    if (toRemove.length === 0) return;
    const label =
      toRemove.length === 1
        ? toRemove[0].name || toRemove[0].email || "User"
        : userCountLabel(toRemove.length);
    const choice = await confirm({
      title: `Remove ${label} from Group?`,
      message: `This removes the group from ${
        toRemove.length === 1 ? "this user" : "these users"
      } (their other groups are unchanged). You can add them back later.`,
      confirmText: "Remove",
    });
    if (!choice) return;
    try {
      const result = await assign.mutateAsync({
        id: group.id,
        remove: toRemove.map((u) => u.id),
      });
      setSelectedRows({});
      if (result.failed?.length) {
        await confirm({
          title: "Some Users Were Not Removed",
          message: <FailureList failed={result.failed} />,
          confirmText: "OK",
        });
      }
    } catch (error) {
      await confirm({
        title: "Remove Failed",
        message: (error as Error).message,
        confirmText: "OK",
      });
    }
  };

  const columns = GroupUsersTableColumns(
    (user) => removeUsers([user]),
    assign.isPending,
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
        text={"Users"}
        columns={columns}
        data={users}
        initialPageSize={25}
        globalFilterFn={searchFilter}
        showResetFilterButton={false}
        searchPlaceholder={"Search by name, email or role..."}
        noResultsTitle={"No Users"}
        noResultsDescription={"No users match your search."}
        paginationPaddingClassName={"px-0 pt-8 flex-wrap gap-4"}
        columnVisibility={{
          select: canManage,
          remove_from_group: canManage,
        }}
        onRowClick={(row, cell) => {
          if (ROW_CLICK_IGNORED.has(cell)) return;
          navigate(`/users/${encodeURIComponent(row.original.id)}`);
        }}
        mobileRows={(table) => (
          <GroupUserCards
            table={table}
            canManage={canManage}
            removing={assign.isPending}
            onRemove={(user) => removeUsers([user])}
          />
        )}
        getStartedCard={
          <NoResults
            className={"py-4"}
            title={"This group has no assigned users yet"}
            description={
              canManage
                ? "Assign existing users to this group to see them listed here."
                : "No users have this group assigned."
            }
            icon={<TeamIcon size={20} className={"fill-nb-gray-300"} />}
          >
            {canManage && (
              <div className={"flex gap-4 items-center justify-center mt-4"}>
                <Button
                  variant={"secondary"}
                  size={"sm"}
                  onClick={() => setOpen(true)}
                >
                  <PlusCircle size={16} />
                  Assign Users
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
                  label={"User(s) selected"}
                  selectedItems={pageSelection}
                  onCanceled={() => setSelectedRows({})}
                  rightSide={
                    <FullTooltip
                      content={
                        <span className={"text-xs"}>
                          Remove Users from Group
                        </span>
                      }
                    >
                      <Button
                        variant={"default-outline"}
                        size={"xs"}
                        className={"!h-9 !w-9"}
                        disabled={assign.isPending}
                        aria-label={"Remove selected users from group"}
                        onClick={() => removeUsers(pageSelection)}
                      >
                        <MinusCircle size={16} className={"shrink-0"} />
                      </Button>
                    </FullTooltip>
                  }
                />
              )}
              {users.length > 0 && canManage && (
                <div
                  className={"flex gap-4 items-center justify-center ml-auto"}
                >
                  <Button
                    variant={"secondary"}
                    size={"sm"}
                    onClick={() => setOpen(true)}
                  >
                    <PlusCircle size={16} />
                    Assign Users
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
              disabled={users.length === 0}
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
        <AssignUserToGroupModal
          groupName={group.name}
          open={open}
          setOpen={setOpen}
          memberIds={memberIds}
          isSaving={assign.isPending}
          onAssign={addUsers}
        />
      )}
    </GroupDetailsTableContainer>
  );
};
