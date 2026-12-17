// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import { Checkbox } from "@nb/components/Checkbox";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import {
  ENABLED_COLUMN_ID,
  fadeDisabledRowCells,
  SELECT_COLUMN_ID,
} from "@nb/components/table/disabledRowCells";
import { ENABLED_COLUMN_CLASS } from "@nb/components/table/enabledColumnClass";
import {
  formatGroupsChip,
  GroupsPicker,
} from "@nb/components/table/filters/GroupsPicker";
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
import type {
  ColumnDef,
  FilterFn,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import { Layers3Icon, PlusCircle } from "lucide-react";
import { useMemo, useState } from "react";
import type { Group } from "@nb/interfaces/Group";
import { ResourceActionCell } from "@nb/modules/networks/resources/ResourceActionCell";
import ResourceAddressCell from "@nb/modules/networks/resources/ResourceAddressCell";
import { ResourceEnabledCell } from "@nb/modules/networks/resources/ResourceEnabledCell";
import { ResourceGroupCell } from "@nb/modules/networks/resources/ResourceGroupCell";
import ResourceNameCell from "@nb/modules/networks/resources/ResourceNameCell";
import { ResourcePolicyCell } from "@nb/modules/networks/resources/ResourcePolicyCell";
import { ResourceCards } from "@/components/networks/ResourceCards";
import type { ResourceRowActions } from "@/components/networks/resourceActions";
import type { Resource } from "@/lib/types";

type Props = {
  resources: Resource[];
  actions: ResourceRowActions;
  canSelect: boolean;
  rowSelection: RowSelectionState;
  setRowSelection: React.Dispatch<React.SetStateAction<RowSelectionState>>;
  resourceId?: string;
  onFilterReset: () => void;
  onAdd?: () => void;
};

const ROW_CLICK_IGNORED = new Set<string>([
  SELECT_COLUMN_ID,
  ENABLED_COLUMN_ID,
  "groups",
  "policies",
  "actions",
]);

const searchFilter: FilterFn<Resource> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  const r = row.original;
  return (
    (r.name || "").toLowerCase().includes(query) ||
    (r.address || "").toLowerCase().includes(query) ||
    (r.groups || []).some((g) => (g.name || "").toLowerCase().includes(query))
  );
};

const resourceColumns = (
  actions: ResourceRowActions,
  canSelect: boolean,
): ColumnDef<Resource>[] => [
  ...(canSelect
    ? [
        {
          id: SELECT_COLUMN_ID,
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
                onCheckedChange={(value) =>
                  table.toggleAllPageRowsSelected(!!value)
                }
                disabled={table.getRowModel().rows.length === 0}
                aria-label="Select all resources on this page"
              />
            </div>
          ),
          cell: ({ row }) => (
            <div className={"min-w-[20px] max-w-[20px]"}>
              <Checkbox
                checked={row.getIsSelected()}
                variant={"tableCell"}
                onCheckedChange={(value) => row.toggleSelected(!!value)}
                aria-label={`Select ${row.original.name || row.original.id}`}
              />
            </div>
          ),
          enableSorting: false,
          enableHiding: false,
        } satisfies ColumnDef<Resource>,
      ]
    : []),
  {
    id: "id",
    accessorKey: "id",
    filterFn: "exactMatch",
  },
  {
    id: "name",
    accessorFn: (resource) => resource.name || "",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Resource</DataTableHeader>;
    },
    cell: ({ row }) => (
      <ResourceNameCell
        resource={row.original}
        onEdit={
          actions.onEdit
            ? () => actions.onEdit?.(row.original, "resource")
            : undefined
        }
      />
    ),
  },
  {
    id: "address",
    accessorFn: (resource) => resource.address || "",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Address</DataTableHeader>;
    },
    cell: ({ row }) => <ResourceAddressCell resource={row.original} />,
  },
  {
    id: ENABLED_COLUMN_ID,
    accessorFn: (resource) => resource.enabled !== false,
    enableSorting: false,
    meta: { className: ENABLED_COLUMN_CLASS.xl },
    header: ({ column }) => {
      return (
        <DataTableHeader column={column} sorting={false}>
          Active
        </DataTableHeader>
      );
    },
    cell: ({ row }) => (
      <ResourceEnabledCell
        resource={row.original}
        onToggle={
          actions.onToggle ? () => actions.onToggle?.(row.original) : undefined
        }
      />
    ),
  },
  {
    id: "groups",
    accessorFn: (resource) => resource.groups?.length || 0,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Groups</DataTableHeader>;
    },
    cell: ({ row }) => (
      <ResourceGroupCell
        resource={row.original}
        canOpenGroup={actions.canOpenGroup}
        onEdit={
          actions.onEdit
            ? () => actions.onEdit?.(row.original, "resource")
            : undefined
        }
      />
    ),
  },
  {
    id: "group_names",
    accessorFn: (resource) =>
      (resource.groups || []).map((g) => g.name).filter((n): n is string => !!n),
    filterFn: "arrIncludesSome",
  },
  {
    id: "policies",
    accessorFn: (resource) => resource.policies?.length || 0,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Policies</DataTableHeader>;
    },
    cell: ({ row }) => (
      <ResourcePolicyCell
        resource={row.original}
        unknown={actions.policiesUnknown}
        onConfigure={
          actions.onEdit
            ? () => actions.onEdit?.(row.original, "access")
            : undefined
        }
      />
    ),
  },
  {
    id: "has_policies",
    accessorFn: (resource) => (resource.policies?.length || 0) > 0,
    filterFn: (row, columnId, value) =>
      !!actions.policiesUnknown || row.getValue(columnId) === value,
  },
  {
    id: "actions",
    accessorKey: "id",
    header: "",
    enableSorting: false,
    cell: ({ row }) => (
      <ResourceActionCell resource={row.original} actions={actions} />
    ),
  },
];

export default function ResourcesTable({
  resources,
  actions,
  canSelect,
  rowSelection,
  setRowSelection,
  resourceId,
  onFilterReset,
  onAdd,
}: Readonly<Props>) {
  const [sorting, setSorting] = useState<SortingState>([
    {
      id: "name",
      desc: false,
    },
  ]);

  const tableGroups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();
    for (const resource of resources) {
      for (const g of resource.groups || []) {
        if (g?.name && !map.has(g.name)) {
          map.set(g.name, { id: g.id, name: g.name });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [resources]);

  const columns = useMemo(
    () => resourceColumns(actions, canSelect),
    [actions, canSelect],
  );

  const statusOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All", dotClass: "bg-nb-gray-500" },
      { value: true, label: "Active", dotClass: "bg-green-500" },
      { value: false, label: "Inactive", dotClass: "bg-nb-gray-700" },
    ],
    [],
  );

  const policyOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All Resources" },
      { value: true, label: "With Policies" },
      { value: false, label: "Without Policies" },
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
      {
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
      },
      ...(actions.policiesUnknown
        ? []
        : [
            {
              id: "has_policies",
              label: "Policies",
              renderPicker: (p) => (
                <RadioPicker
                  value={p.value as boolean | undefined}
                  onChange={p.onChange}
                  close={p.close}
                  options={policyOptions}
                />
              ),
              formatChip: (v) =>
                formatRadioChip(v as boolean | undefined, policyOptions),
            } satisfies TableFilterDef,
          ]),
    ],
    [statusOptions, policyOptions, tableGroups, actions.policiesUnknown],
  );

  return (
    <DataTable
      id="network-resources"
      showColumnSettings
      wrapperComponent={Card}
      wrapperProps={{ className: "mt-6 pb-2 w-full" }}
      sorting={sorting}
      setSorting={setSorting}
      minimal={true}
      showSearchAndFilters={true}
      inset={false}
      tableClassName={"mt-0"}
      text={"Resources"}
      columns={columns}
      keepStateInLocalStorage={false}
      keepFiltersInLocalStorage={false}
      initialPageSize={25}
      showResetFilterButton={false}
      initialFilters={
        resourceId ? [{ id: "id", value: resourceId }] : undefined
      }
      onFilterReset={onFilterReset}
      useRowId={true}
      rowSelection={rowSelection}
      setRowSelection={setRowSelection}
      enableRowSelection={canSelect}
      resetRowSelectionOnSearch={false}
      resetRowSelectionOnFilter={false}
      globalFilterFn={searchFilter}
      aboveTable={(table) => (
        <TableFilterChips table={table} filters={filterDefs} />
      )}
      data={resources}
      searchPlaceholder={"Search by name, address or group..."}
      getStartedCard={
        <NoResults
          className={"py-4"}
          title={"This network has no resources"}
          description={
            "Add resources to this network to control what peers can access. Resources can be anything from a single IP, a subnet, or a domain."
          }
          icon={<Layers3Icon size={20} className={"text-nb-gray-400"} />}
        />
      }
      noResultsTitle={"No Resources Match"}
      noResultsDescription={"No resources match your search or filters."}
      columnVisibility={{
        id: false,
        group_names: false,
        has_policies: false,
      }}
      cellClassName={fadeDisabledRowCells}
      paginationPaddingClassName={"px-0 pt-8"}
      onRowClick={(row, cell) => {
        if (ROW_CLICK_IGNORED.has(cell)) return;
        actions.onEdit?.(row.original, "resource");
      }}
      rowClassName={actions.onEdit ? "cursor-pointer" : undefined}
      mobileRows={(table) => (
        <ResourceCards table={table} actions={actions} canSelect={canSelect} />
      )}
      rightSide={() =>
        onAdd && (
          <Button
            variant={"primary"}
            className={"ml-auto"}
            onClick={onAdd}
            data-testid={"add-resource"}
          >
            <PlusCircle size={16} />
            Add
          </Button>
        )
      }
    >
      {(table) => (
        <>
          <TableFiltersButton
            table={table}
            filters={filterDefs}
            disabled={resources.length == 0}
          />
          <DataTableRowsPerPage table={table} disabled={resources.length == 0} />
          <DataTableResetFilterButton
            table={table}
            onClick={() => {
              table.setPageIndex(0);
              table.setColumnFilters([]);
              table.setGlobalFilter("");
              onFilterReset();
            }}
          />
        </>
      )}
    </DataTable>
  );
}
