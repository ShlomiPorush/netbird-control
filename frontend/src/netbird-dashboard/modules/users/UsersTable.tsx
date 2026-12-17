// Modified by netbird-control on 2026-12-17. See NOTICE.md.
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
import MultipleGroups from "@nb/components/ui/MultipleGroups";
import { ColumnDef, FilterFn, SortingState } from "@tanstack/react-table";
import { IconSettings2 } from "@tabler/icons-react";
import { AlertTriangle, ExternalLinkIcon, MailPlus, RefreshCcw } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import TeamIcon from "@nb/assets/icons/TeamIcon";
import { useLocalStorage } from "@nb/hooks/useLocalStorage";
import type { Group } from "@nb/interfaces/Group";
import LastTimeRow from "@nb/modules/common-table-rows/LastTimeRow";
import EmptyRow from "@nb/modules/common-table-rows/EmptyRow";
import UserActionCell from "@nb/modules/users/table-cells/UserActionCell";
import UserNameCell from "@nb/modules/users/table-cells/UserNameCell";
import UserRoleCell from "@nb/modules/users/table-cells/UserRoleCell";
import UserStatusCell from "@nb/modules/users/table-cells/UserStatusCell";
import UserInviteModal from "@nb/modules/users/UserInviteModal";
import type { UsersTab } from "@nb/modules/users/UsersTabs";
import { UserCards } from "@/components/users/UserCards";
import {
  isOwner,
  isViewerUser,
  neverLoggedIn,
  userStatus,
} from "@/components/users/userRules";
import { useViewer } from "@/contexts/ViewerContext";
import type { NbGroup, NbUser } from "@/lib/types";

export type UserRow = NbUser & {
  is_current: boolean;
  can_delete: boolean;
  group_badges: Group[];
};

const searchFilter: FilterFn<UserRow> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  const user = row.original;
  return [user.name, user.email, user.role].some((field) =>
    (field || "").toLowerCase().includes(query),
  );
};

const ROW_CLICK_IGNORED = new Set(["status", "auto_groups", "id"]);

export const UsersTableColumns: ColumnDef<UserRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Name</DataTableHeader>;
    },
    accessorFn: (row) => row.name || row.email || "",
    sortingFn: "text",
    meta: { minWidth: 260 },
    cell: ({ row }) => (
      <UserNameCell
        user={row.original}
        isCurrent={row.original.is_current}
        fluid={true}
      />
    ),
  },
  {
    accessorKey: "is_current",
    sortingFn: "basic",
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
    accessorFn: (row) => userStatus(row).key,
    filterFn: "exactMatch",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Status</DataTableHeader>;
    },
    sortingFn: "text",
    cell: ({ row }) => <UserStatusCell user={row.original} />,
  },

  {
    id: "auto_groups",
    accessorFn: (row) => row.groups?.length ?? 0,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Groups</DataTableHeader>;
    },
    sortingFn: "basic",
    cell: ({ row }) => (
      <MultipleGroups
        groups={row.original.group_badges}
        label={"Auto-assigned Groups"}
      />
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
    accessorKey: "id",
    header: "",
    sortingFn: "text",
    meta: { fit: true },
    cell: ({ row }) => (
      <UserActionCell
        user={row.original}
        canDelete={row.original.can_delete}
      />
    ),
  },
];

type Props = {
  tab: UsersTab;
  users?: NbUser[];
  groups?: NbGroup[];
  isLoading?: boolean;
  loadError?: string;
  headingTarget?: HTMLHeadingElement | null;
  onRefresh: () => void;
};

export default function UsersTable({
  tab,
  users,
  groups,
  isLoading,
  loadError,
  headingTarget,
  onRefresh,
}: Readonly<Props>) {
  const navigate = useNavigate();
  const { viewer, tenantAdmin } = useViewer();
  const serviceUsers = tab === "service-users";

  // Default sorting state of the table
  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort/" + tab,
    [
      {
        id: "is_current",
        desc: true,
      },
      {
        id: "name",
        desc: false,
      },
    ],
  );

  const rows = useMemo<UserRow[] | undefined>(() => {
    if (!users) return undefined;
    const groupById = new Map((groups ?? []).map((g) => [g.id, g]));
    const stable = [...users].sort((a, b) => a.id.localeCompare(b.id));
    return stable.map((user) => {
      const current = isViewerUser(user, viewer);
      return {
        ...user,
        is_current: current,
        can_delete: tenantAdmin && !isOwner(user) && !current,
        group_badges: (user.groups ?? []).map((ref) => {
          const group = groupById.get(ref.id);
          return {
            id: ref.id,
            name: group?.name ?? ref.name,
            issued: group?.issued as Group["issued"],
            peers_count: group?.peers_count,
          };
        }),
      };
    });
  }, [users, groups, viewer, tenantAdmin]);

  const statusOptions = useMemo<RadioOption<string | undefined>[]>(
    () => [
      { value: undefined, label: "All", dotClass: "bg-nb-gray-500" },
      { value: "active", label: "Active", dotClass: "bg-green-500" },
      { value: "pending", label: "Pending", dotClass: "bg-netbird" },
      { value: "invited", label: "Invited", dotClass: "bg-yellow-400" },
      { value: "blocked", label: "Blocked", dotClass: "bg-red-500" },
    ],
    [],
  );

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      {
        id: "status",
        label: "Status",
        renderPicker: (p) => (
          <RadioPicker
            value={p.value as string | undefined}
            onChange={p.onChange}
            close={p.close}
            options={statusOptions}
          />
        ),
        formatChip: (v) =>
          formatRadioChip(v as string | undefined, statusOptions),
      },
    ],
    [statusOptions],
  );

  const noUsers = !users || users.length === 0;

  return (
      <DataTable
        id="users"
        showColumnSettings
        key={tab}
        uniqueKey={tab}
        headingTarget={headingTarget}
        isLoading={isLoading}
        keepFiltersInLocalStorage={false}
        text={serviceUsers ? "Service Users" : "Users"}
        sorting={sorting}
        setSorting={setSorting}
        columns={UsersTableColumns}
        data={rows}
        initialPageSize={25}
        paginationPaddingClassName={
          "px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        }
        globalFilterFn={searchFilter}
        showResetFilterButton={false}
        noResultsTitle={serviceUsers ? "No Service Users" : "No Users"}
        noResultsDescription={
          serviceUsers
            ? "No service users match your filters."
            : "No users match your filters."
        }
        aboveTable={(table) => (
          <TableFilterChips table={table} filters={filterDefs} />
        )}
        columnVisibility={{
          is_current: false,
          id: tenantAdmin,
        }}
        onRowClick={(row, cell) => {
          if (ROW_CLICK_IGNORED.has(cell)) return;
          navigate(`/users/${encodeURIComponent(row.original.id)}`);
        }}
        mobileRows={(table) => <UserCards table={table} />}
        searchPlaceholder={"Search by name, email or role..."}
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
              title={
                serviceUsers
                  ? "Couldn't Load Service Users"
                  : "Couldn't Load Users"
              }
              description={`The user list couldn't be loaded (${loadError}). Refresh to try again.`}
              button={
                <Button variant={"primary"} onClick={onRefresh}>
                  <RefreshCcw size={14} />
                  Refresh
                </Button>
              }
            />
          ) : serviceUsers ? (
            <GetStartedTest
              icon={
                <SquareIcon
                  icon={
                    <IconSettings2 size={20} className={"text-nb-gray-200"} />
                  }
                  color={"gray"}
                  size={"large"}
                />
              }
              title={"No Service Users"}
              description={
                "This account has no service users. Service users created in NetBird appear here."
              }
              learnMore={
                <>
                  Learn more about
                  <InlineLink
                    href={
                      "https://docs.netbird.io/how-to/access-netbird-public-api"
                    }
                    target={"_blank"}
                  >
                    Service Users
                    <ExternalLinkIcon size={12} />
                  </InlineLink>
                </>
              }
            />
          ) : (
            <GetStartedTest
              icon={
                <SquareIcon
                  icon={<TeamIcon className={"fill-nb-gray-200"} size={20} />}
                  color={"gray"}
                  size={"large"}
                />
              }
              title={"Add New Users"}
              description={
                "It looks like you don't have any users yet. Get started by inviting users to your account."
              }
              button={
                tenantAdmin && (
                  <div className={"flex flex-col items-center justify-center"}>
                    <InviteUserButton />
                  </div>
                )
              }
              learnMore={
                <>
                  Learn more about
                  <InlineLink
                    href={
                      "https://docs.netbird.io/how-to/add-users-to-your-network"
                    }
                    target={"_blank"}
                  >
                    Users
                    <ExternalLinkIcon size={12} />
                  </InlineLink>
                </>
              }
            />
          )
        }
        rightSide={() =>
          !serviceUsers &&
          tenantAdmin &&
          !noUsers && (
            <InviteUserButton className={"ml-auto"} />
          )
        }
      >
        {(table) => {
          return (
            <>
              <TableFiltersButton
                table={table}
                filters={filterDefs}
                disabled={noUsers}
              />
              <DataTableRowsPerPage table={table} disabled={noUsers} />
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
          );
        }}
      </DataTable>
  );
}

type InviteUserButtonProps = {
  className?: string;
};

export const InviteUserButton = ({ className }: InviteUserButtonProps) => {
  return (
    <UserInviteModal>
      <Button variant={"primary"} className={className}>
        <MailPlus size={16} />
        Invite User
      </Button>
    </UserInviteModal>
  );
};
