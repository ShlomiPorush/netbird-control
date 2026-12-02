// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import { Checkbox } from "@nb/components/Checkbox";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import {
  ColumnDef,
  FilterFn,
  RowSelectionState,
  SortingState,
  Table,
} from "@tanstack/react-table";
import { cn } from "@nb/utils/helpers";
import { useState } from "react";
import { PostureCheckChecksCell } from "@nb/modules/posture-checks/table/cells/PostureCheckChecksCell";
import { PostureCheckNameCell } from "@nb/modules/posture-checks/table/cells/PostureCheckNameCell";
import type { PostureCheck } from "@/lib/types";

type Props = {
  checks: PostureCheck[];
  selectedIds: string[];
  onSave: (ids: string[]) => void;
  onRefresh: () => void;
  onView: (check: PostureCheck) => void;
};

const searchFilter: FilterFn<PostureCheck> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  return (
    row.original.name.toLowerCase().includes(query) ||
    (row.original.description || "").toLowerCase().includes(query)
  );
};

const selectedOf = (selection: RowSelectionState) =>
  Object.keys(selection).filter((id) => selection[id]);

export default function PostureCheckBrowseTable({
  checks,
  selectedIds,
  onSave,
  onRefresh,
  onView,
}: Readonly<Props>) {
  const [sorting, setSorting] = useState<SortingState>([
    {
      id: "name",
      desc: false,
    },
  ]);

  const [selectedRows, setSelectedRows] = useState<RowSelectionState>(() =>
    Object.fromEntries(selectedIds.map((id) => [id, true])),
  );
  const selectedCount = selectedOf(selectedRows).filter((id) =>
    checks.some((check) => check.id === id),
  ).length;

  return (
    <div className={""}>
      <DataTable
        showResetFilterButton={false}
        rowSelection={selectedRows}
        setRowSelection={setSelectedRows}
        useRowId={true}
        keepStateInLocalStorage={false}
        text={"Posture Check"}
        sorting={sorting}
        wrapperClassName={""}
        setSorting={setSorting}
        columns={PostureChecksColumns(onView)}
        showHeader={true}
        tableClassName={"mt-6 !border-0"}
        rowClassName={"!border-b-0 px-10"}
        data={checks}
        globalFilterFn={searchFilter}
        searchPlaceholder={"Search by name and description..."}
        noResultsTitle={"No Posture Checks"}
        noResultsDescription={"No posture checks match your search."}
        onRowClick={(row) => row.toggleSelected()}
        mobileRows={(table) => (
          <BrowseCards table={table} onView={onView} />
        )}
        getStartedCard={
          <div className={"px-8 py-10 text-center text-sm text-nb-gray-400"}>
            There are no posture checks yet. Create them in Operations →
            Posture Checks.
          </div>
        }
        rightSide={() => (
          <>
            {checks.length > 0 && (
              <Button
                variant={"primary"}
                className={"ml-auto"}
                onClick={() =>
                  onSave(
                    checks
                      .filter((check) => selectedRows[check.id])
                      .map((check) => check.id),
                  )
                }
              >
                Save Selection ({selectedCount})
              </Button>
            )}
          </>
        )}
      >
        {() => {
          return (
            <DataTableRefreshButton
              isDisabled={checks.length == 0}
              onClick={onRefresh}
            />
          );
        }}
      </DataTable>
    </div>
  );
}

function BrowseCards({
  table,
  onView,
}: {
  table: Table<PostureCheck>;
  onView: (check: PostureCheck) => void;
}) {
  return (
    <div className={"px-4 pb-6 flex flex-col gap-2"}>
      {table.getRowModel().rows.map((row) => (
        <div
          key={row.id}
          role={"checkbox"}
          aria-checked={row.getIsSelected()}
          tabIndex={0}
          onClick={() => row.toggleSelected()}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
              e.preventDefault();
              row.toggleSelected();
            }
          }}
          className={cn(
            "flex items-center gap-3 rounded-lg border p-3 cursor-pointer min-w-0 transition-colors",
            row.getIsSelected()
              ? "border-netbird/50 bg-netbird/5 dark:bg-netbird/10"
              : "border-nb-gray-900 bg-white dark:bg-nb-gray-940",
          )}
        >
          <span className={"shrink-0 flex pointer-events-none"}>
            <Checkbox checked={row.getIsSelected()} variant={"tableCell"} tabIndex={-1} />
          </span>
          <div className={"min-w-0 flex-1"}>
            <PostureCheckNameCell small={true} check={row.original} />
          </div>
          <PostureCheckChecksCell
            check={row.original}
            onClick={() => onView(row.original)}
          />
        </div>
      ))}
    </div>
  );
}

export const PostureChecksColumns = (
  onView: (check: PostureCheck) => void,
): ColumnDef<PostureCheck>[] => [
  {
    id: "select",
    header: ({ table }) => (
      <div className={"min-w-[20px] max-w-[20px]"}>
        <Checkbox
          checked={
            table.getIsAllRowsSelected()
              ? true
              : table.getIsSomeRowsSelected()
              ? "indeterminate"
              : false
          }
          onCheckedChange={(value) => table.toggleAllRowsSelected(!!value)}
          aria-label="Select all"
        />
      </div>
    ),
    cell: ({ row }) => (
      <div className={"min-w-[20px] max-w-[20px]"}>
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          onClick={(e) => e.stopPropagation()}
          aria-label={`Select ${row.original.name}`}
          variant={"tableCell"}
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
    cell: ({ row }) => (
      <PostureCheckNameCell small={true} check={row.original} />
    ),
  },
  {
    id: "checks",
    accessorFn: (row) => Object.keys(row.checks || {}).length,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Checks</DataTableHeader>;
    },
    cell: ({ row }) => (
      <PostureCheckChecksCell
        check={row.original}
        onClick={() => onView(row.original)}
      />
    ),
  },
];
