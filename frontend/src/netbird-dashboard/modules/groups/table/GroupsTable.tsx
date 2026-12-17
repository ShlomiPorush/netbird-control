// Modified by netbird-control on 2026-12-17. See NOTICE.md.
import Button from "@nb/components/Button";
import { Checkbox } from "@nb/components/Checkbox";
import FullTooltip from "@nb/components/FullTooltip";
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
import {
  ColumnDef,
  FilterFn,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import { AlertTriangle, FolderGit2, RefreshCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AddGroupButton } from "@nb/components/ui/AddGroupButton";
import { useLocalStorage } from "@nb/hooks/useLocalStorage";
import type { Group } from "@nb/interfaces/Group";
import { GroupsMultiSelect } from "@nb/modules/groups/GroupsMultiSelect";
import GroupsActionCell from "@nb/modules/groups/table/GroupsActionCell";
import GroupsCountCell from "@nb/modules/groups/table/GroupsCountCell";
import GroupsNameCell from "@nb/modules/groups/table/GroupsNameCell";
import { GroupCards } from "@/components/groups/GroupCards";
import { GROUP_TAB_ICONS } from "@/components/groups/groupIcons";
import {
  GROUP_TABS,
  type GroupCounts,
  type GroupTab,
  groupDeletable,
  groupDeleteBlockedReason,
  groupInUse,
  groupTabHref,
} from "@/components/groups/groupRules";
import { useViewer } from "@/contexts/ViewerContext";
import type { NbGroup } from "@/lib/types";

const COUNT_TOOLTIPS: Record<GroupTab, string> = {
  users: "Users",
  peers: "Peers",
  policies: "Policies",
  resources: "Network Resources",
  routes: "Network Routes",
  nameservers: "Nameservers",
  zones: "Zones",
  "setup-keys": "Setup Keys",
};

const ROW_CLICK_IGNORED = new Set<string>([
  "select",
  "id",
  ...GROUP_TABS.map((t) => t.countKey),
]);

const searchFilter: FilterFn<NbGroup> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  return row.original.name.toLowerCase().includes(query);
};

const countColumns: ColumnDef<NbGroup>[] = GROUP_TABS.map((tab) => ({
  accessorKey: tab.countKey,
  meta: { label: COUNT_TOOLTIPS[tab.key] },
  header: ({ column }) => {
    return (
      <DataTableHeader
        column={column}
        center={tab.key === "setup-keys"}
        tooltip={
          <div className={"text-xs normal-case"}>{COUNT_TOOLTIPS[tab.key]}</div>
        }
      >
        {GROUP_TAB_ICONS[tab.key](12)}
      </DataTableHeader>
    );
  },
  cell: ({ row }) => (
    <GroupsCountCell
      icon={GROUP_TAB_ICONS[tab.key](10)}
      groupName={row.original.name}
      href={groupTabHref(row.original.id, tab.key)}
      text={
        tab.key === "policies"
          ? row.original.policies_count === 1
            ? "Policy"
            : "Policies"
          : tab.usedIn
      }
      count={(row.original[tab.countKey] as number) || 0}
    />
  ),
}));

export const GroupsTableColumns = (
  canDelete: boolean,
): ColumnDef<NbGroup>[] => [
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
          disabled={!table.getRowModel().rows.some((row) => row.getCanSelect())}
          aria-label="Select all groups on this page"
        />
      </div>
    ),
    cell: ({ row }) => {
      const canSelect = row.getCanSelect();
      const disabledReason = groupDeleteBlockedReason(row.original);
      return (
        <div className={"min-w-[20px] max-w-[20px]"}>
          <FullTooltip
            content={<div className={"text-xs max-w-xs"}>{disabledReason}</div>}
            interactive={false}
            disabled={canSelect || !disabledReason}
          >
            <Checkbox
              checked={row.getIsSelected() && canSelect}
              variant={"tableCell"}
              onCheckedChange={(value) => row.toggleSelected(!!value)}
              disabled={!canSelect}
              aria-label={`Select ${row.original.name}`}
            />
          </FullTooltip>
        </div>
      );
    },
    enableSorting: false,
    enableHiding: false,
  },
  {
    accessorKey: "name",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Name</DataTableHeader>;
    },
    meta: { minWidth: 240 },
    cell: ({ row }) => {
      const in_use = !!row.getValue("in_use");
      return (
        <GroupsNameCell
          active={in_use}
          group={{
            id: row.original.id,
            issued: row.original.issued as Group["issued"],
            name: row.original.name,
          }}
        />
      );
    },
    sortingFn: "text",
  },
  ...countColumns,
  {
    id: "in_use",
    header: ({ column }) => {
      return <DataTableHeader column={column}>In Use</DataTableHeader>;
    },
    sortingFn: "basic",
    accessorFn: (group) => groupInUse(group as GroupCounts),
  },
  {
    accessorKey: "id",
    header: "",
    enableSorting: false,
    meta: { fit: true },
    cell: ({ row }) => (
      <GroupsActionCell group={row.original} canDelete={canDelete} />
    ),
  },
];

type Props = {
  groups?: NbGroup[];
  isLoading?: boolean;
  loadError?: string;
  headingTarget?: HTMLHeadingElement | null;
  onRefresh: () => void;
};

export default function GroupsTable({
  groups,
  isLoading,
  loadError,
  headingTarget,
  onRefresh,
}: Readonly<Props>) {
  const { tenantAdmin } = useViewer();
  const navigate = useNavigate();
  const path = useLocation().pathname;
  const [selectedRows, setSelectedRows] = useState<RowSelectionState>({});
  const columns = useMemo(() => GroupsTableColumns(tenantAdmin), [tenantAdmin]);

  // Drop selections whose group has been deleted or has picked up a dependency
  // since it was checked, so a group can never silently re-enter the batch when
  // it becomes deletable again.
  useEffect(() => {
    setSelectedRows((prev) => {
      const selectedIds = Object.keys(prev);
      if (selectedIds.length === 0) return prev;
      const deletableIds = new Set(
        groups?.filter(groupDeletable).map((group) => group.id),
      );
      const remaining = selectedIds.filter((id) => deletableIds.has(id));
      if (remaining.length === selectedIds.length) return prev;
      return Object.fromEntries(remaining.map((id) => [id, prev[id]]));
    });
  }, [groups]);

  // Default sorting state of the table
  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [
      {
        id: "in_use",
        desc: true,
      },
      {
        id: "name",
        desc: false,
      },
    ],
  );

  const usageOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All" },
      { value: true, label: "Used" },
      { value: false, label: "Unused" },
    ],
    [],
  );

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      {
        id: "in_use",
        label: "Usage",
        renderPicker: (p) => (
          <RadioPicker
            value={p.value as boolean | undefined}
            onChange={p.onChange}
            close={p.close}
            options={usageOptions}
          />
        ),
        formatChip: (v) =>
          formatRadioChip(v as boolean | undefined, usageOptions),
      },
    ],
    [usageOptions],
  );

  const noGroups = !groups || groups.length === 0;

  return (
    <DataTable
      id="groups"
      showColumnSettings
      headingTarget={headingTarget}
      rowSelection={selectedRows}
      setRowSelection={setSelectedRows}
      enableRowSelection={(row) => tenantAdmin && groupDeletable(row.original)}
      useRowId={true}
      resetRowSelectionOnFilter={true}
      keepFiltersInLocalStorage={false}
      text={"Groups"}
      sorting={sorting}
      isLoading={isLoading}
      setSorting={setSorting}
      columns={columns}
      data={groups}
      initialPageSize={25}
      paginationPaddingClassName={"px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"}
      globalFilterFn={searchFilter}
      showResetFilterButton={false}
      searchPlaceholder={"Search group by name..."}
      noResultsTitle={"No Groups"}
      noResultsDescription={"No groups match your filters."}
      onRowClick={(row, cell) => {
        if (ROW_CLICK_IGNORED.has(cell)) return;
        navigate(`/groups/${encodeURIComponent(row.original.id)}`);
      }}
      mobileRows={(table) => (
        <GroupCards table={table} canDelete={tenantAdmin} />
      )}
      getStartedCard={
        <GetStartedTest
          icon={
            <SquareIcon
              icon={
                loadError !== undefined ? (
                  <AlertTriangle size={20} className={"text-nb-gray-200"} />
                ) : (
                  <FolderGit2 size={20} className={"text-nb-gray-200"} />
                )
              }
              color={"gray"}
              size={"large"}
            />
          }
          title={loadError !== undefined ? "Couldn't Load Groups" : "No Groups"}
          description={
            loadError !== undefined
              ? `The group list couldn't be loaded (${loadError}). Refresh to try again.`
              : "Groups are loaded from the NetBird API."
          }
          button={
            loadError !== undefined ? (
              <Button variant={"primary"} onClick={onRefresh}>
                <RefreshCcw size={14} />
                Refresh
              </Button>
            ) : (
              tenantAdmin && (
                <div className={"flex flex-col items-center justify-center"}>
                  <AddGroupButton />
                </div>
              )
            )
          }
        />
      }
      rightSide={(table) => (
        <>
          {tenantAdmin && (
            <GroupsMultiSelect
              selectedGroups={table
                .getRowModel()
                .rows.filter(
                  (row) => row.getIsSelected() && groupDeletable(row.original),
                )
                .map((row) => row.original)}
              onCanceled={() => setSelectedRows({})}
            />
          )}
          {tenantAdmin && !noGroups && <AddGroupButton />}
        </>
      )}
      aboveTable={(table) => (
        <TableFilterChips table={table} filters={filterDefs} />
      )}
      columnVisibility={{
        select: tenantAdmin,
        in_use: false,
      }}
    >
      {(table) => (
        <>
          <TableFiltersButton
            table={table}
            filters={filterDefs}
            disabled={noGroups}
          />
          <DataTableRowsPerPage table={table} disabled={noGroups} />
          <DataTableRefreshButton onClick={onRefresh} />
          <DataTableResetFilterButton
            table={table}
            onClick={() => {
              table.setPageIndex(0);
              table.resetColumnFilters(true);
              table.setGlobalFilter("");
              setSelectedRows({});
            }}
          />
        </>
      )}
    </DataTable>
  );
}
