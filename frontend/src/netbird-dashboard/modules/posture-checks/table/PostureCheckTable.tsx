// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import InlineLink from "@nb/components/InlineLink";
import SquareIcon from "@nb/components/SquareIcon";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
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
import { useLocalStorage } from "@nb/hooks/useLocalStorage";
import { IconCirclePlus } from "@tabler/icons-react";
import type { ColumnDef, FilterFn, SortingState } from "@tanstack/react-table";
import {
  AlertTriangle,
  ExternalLinkIcon,
  RefreshCcw,
  ShieldCheck,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import PostureCheckModal from "@nb/modules/posture-checks/modal/PostureCheckModal";
import { PostureCheckActionCell } from "@nb/modules/posture-checks/table/cells/PostureCheckActionCell";
import { PostureCheckChecksCell } from "@nb/modules/posture-checks/table/cells/PostureCheckChecksCell";
import { PostureCheckNameCell } from "@nb/modules/posture-checks/table/cells/PostureCheckNameCell";
import { PostureCheckPolicyUsageCell } from "@nb/modules/posture-checks/table/cells/PostureCheckPolicyUsageCell";
import { isCheckActive } from "@/components/policies/postureCheckKinds";
import { PostureCheckCards } from "@/components/posture-checks/PostureCheckCards";
import type { PostureCheckRow } from "@/components/posture-checks/postureCheckRows";
import type { Policy, PostureCheck } from "@/lib/types";

type Props = {
  isLoading: boolean;
  rows?: PostureCheckRow[];
  loadError?: string;
  headingTarget?: HTMLHeadingElement | null;
  onRefresh: () => void;
  onOpenPolicy: (policy: Policy) => void;
};

const searchFilter: FilterFn<PostureCheckRow> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  return (
    row.original.name.toLowerCase().includes(query) ||
    (row.original.description || "").toLowerCase().includes(query)
  );
};

const ROW_CLICK_IGNORED = new Set<string>(["id", "access_control_usage"]);

const Columns = (
  onOpenPolicy: (policy: Policy) => void,
  onEdit: (check: PostureCheck) => void,
): ColumnDef<PostureCheckRow>[] => [
  {
    accessorKey: "name",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Name</DataTableHeader>;
    },
    meta: { minWidth: 240 },
    cell: ({ row }) => (
      <PostureCheckNameCell
        check={row.original}
        active={row.original.active}
        fluid={true}
      />
    ),
  },
  {
    id: "active",
    accessorKey: "active",
    sortingFn: "basic",
    filterFn: "equals",
  },
  {
    id: "checks",
    accessorFn: (row) =>
      Object.keys(row.checks || {}).filter((key) =>
        isCheckActive(row.checks, key),
      ).length,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Checks</DataTableHeader>;
    },
    cell: ({ row }) => <PostureCheckChecksCell check={row.original} />,
  },
  {
    id: "access_control_usage",
    accessorFn: (row) => row.policies.length,
    sortingFn: "basic",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Policies</DataTableHeader>;
    },
    cell: ({ row }) => (
      <PostureCheckPolicyUsageCell
        check={row.original}
        onOpenPolicy={onOpenPolicy}
      />
    ),
  },

  {
    accessorKey: "id",
    header: "",
    enableSorting: false,
    meta: { fit: true },
    cell: ({ row }) => (
      <PostureCheckActionCell check={row.original} onEdit={onEdit} />
    ),
  },
];

export default function PostureCheckTable({
  rows,
  isLoading,
  loadError,
  headingTarget,
  onRefresh,
  onOpenPolicy,
}: Props) {
  const path = useLocation().pathname;

  // Default sorting state of the table
  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [
      {
        id: "active",
        desc: true,
      },
    ],
  );

  const [postureCheckModal, setPostureCheckModal] = useState(false);
  const [currentRow, setCurrentRow] = useState<PostureCheck>();

  const openCheck = useCallback((check?: PostureCheck) => {
    setCurrentRow(check);
    setPostureCheckModal(true);
  }, []);

  const columns = useMemo(
    () => Columns(onOpenPolicy, openCheck),
    [onOpenPolicy, openCheck],
  );

  const statusOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All", dotClass: "bg-nb-gray-500" },
      { value: true, label: "Active", dotClass: "bg-green-500" },
      { value: false, label: "Inactive", dotClass: "bg-nb-gray-700" },
    ],
    [],
  );

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      {
        id: "active",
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
    ],
    [statusOptions],
  );

  const noChecks = !rows || rows.length === 0;

  return (
    <div className={""}>
      <PostureCheckModal
        open={postureCheckModal}
        key={currentRow ? currentRow.id : "new"}
        onOpenChange={setPostureCheckModal}
        postureCheck={currentRow}
      />

      <DataTable
        id="posture-checks"
        showColumnSettings
        headingTarget={headingTarget}
        isLoading={isLoading}
        inset={false}
        keepFiltersInLocalStorage={false}
        text={"Posture Check"}
        sorting={sorting}
        wrapperClassName={""}
        setSorting={setSorting}
        columns={columns}
        globalFilterFn={searchFilter}
        showHeader={true}
        initialPageSize={25}
        showResetFilterButton={false}
        noResultsTitle={"No Posture Checks"}
        noResultsDescription={"No posture checks match your filters."}
        columnVisibility={{
          active: false,
        }}
        aboveTable={(table) => (
          <TableFilterChips table={table} filters={filterDefs} />
        )}
        onRowClick={(row, cell) => {
          if (ROW_CLICK_IGNORED.has(cell)) return;
          openCheck(row.original);
        }}
        mobileRows={(table) => (
          <PostureCheckCards
            table={table}
            onOpen={openCheck}
            onOpenPolicy={onOpenPolicy}
          />
        )}
        data={rows}
        searchPlaceholder={"Search by name and description..."}
        rightSide={() => (
          <>
            {!noChecks && (
              <Button
                variant={"primary"}
                className={"ml-auto"}
                onClick={() => openCheck(undefined)}
                data-testid={"open-add-posture-check"}
              >
                <IconCirclePlus size={16} />
                Add Posture Check
              </Button>
            )}
          </>
        )}
        getStartedCard={
          <GetStartedTest
            icon={
              <SquareIcon
                icon={
                  loadError !== undefined ? (
                    <AlertTriangle size={20} className={"text-nb-gray-200"} />
                  ) : (
                    <ShieldCheck size={23} className={"text-nb-gray-200"} />
                  )
                }
                color={"gray"}
                size={"large"}
              />
            }
            title={
              loadError !== undefined
                ? "Couldn't Load Posture Checks"
                : "Create Posture Check"
            }
            description={
              loadError !== undefined
                ? `The posture check list couldn't be loaded (${loadError}). Refresh to try again.`
                : "Add posture checks to further restrict access in your network. E.g., only clients with a specific NetBird client version, operating system or location are allowed to connect."
            }
            button={
              loadError !== undefined ? (
                <Button variant={"primary"} onClick={onRefresh}>
                  <RefreshCcw size={14} />
                  Refresh
                </Button>
              ) : (
                <Button
                  variant={"primary"}
                  className={"ml-auto"}
                  onClick={() => openCheck(undefined)}
                  data-testid={"open-add-posture-check"}
                >
                  <IconCirclePlus size={16} />
                  Create Posture Check
                </Button>
              )
            }
            learnMore={
              loadError !== undefined ? undefined : (
                <>
                  Learn more about
                  <InlineLink
                    href={
                      "https://docs.netbird.io/how-to/manage-posture-checks"
                    }
                    target={"_blank"}
                  >
                    Posture Checks
                    <ExternalLinkIcon size={12} />
                  </InlineLink>
                </>
              )
            }
          />
        }
      >
        {(table) => {
          return (
            <>
              <TableFiltersButton
                table={table}
                filters={filterDefs}
                disabled={noChecks}
              />
              <DataTableRefreshButton onClick={onRefresh} />
              <DataTableResetFilterButton
                table={table}
                onClick={() => {
                  table.setPageIndex(0);
                  table.resetColumnFilters();
                  table.resetGlobalFilter();
                }}
              />
            </>
          );
        }}
      </DataTable>
    </div>
  );
}
