// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import InlineLink from "@nb/components/InlineLink";
import SquareIcon from "@nb/components/SquareIcon";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
import { DataTableRowsPerPage } from "@nb/components/table/DataTableRowsPerPage";
import {
  CheckboxListPicker,
  CheckboxOption,
  formatCheckboxChip,
} from "@nb/components/table/filters/CheckboxListPicker";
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
  formatTextChip,
  TextInputPicker,
} from "@nb/components/table/filters/TextInputPicker";
import {
  TableFilterChips,
  TableFilterDef,
  TableFiltersButton,
} from "@nb/components/table/TableFilters";
import GetStartedTest from "@nb/components/ui/GetStartedTest";
import type { ColumnDef, FilterFn, SortingState } from "@tanstack/react-table";
import {
  AlertTriangle,
  ExternalLinkIcon,
  PlusCircle,
  RefreshCcw,
  Wand2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import AccessControlIcon from "@nb/assets/icons/AccessControlIcon";
import { useLocalStorage } from "@nb/hooks/useLocalStorage";
import type { Group } from "@nb/interfaces/Group";
import AccessControlModal from "@nb/modules/access-control/AccessControlModal";
import AccessControlActionCell from "@nb/modules/access-control/table/AccessControlActionCell";
import AccessControlDestinationsCell from "@nb/modules/access-control/table/AccessControlDestinationsCell";
import AccessControlDirectionCell from "@nb/modules/access-control/table/AccessControlDirectionCell";
import AccessControlNameCell from "@nb/modules/access-control/table/AccessControlNameCell";
import AccessControlProtoPortsCell from "@nb/modules/access-control/table/AccessControlProtoPortsCell";
import AccessControlSourcesCell from "@nb/modules/access-control/table/AccessControlSourcesCell";
import { PolicyCards } from "@/components/policies/PolicyCards";
import type { PolicyRow } from "@/components/policies/policyRules";
import { TidyNamesModal } from "@/components/policies/TidyNamesModal";
import type { Policy } from "@/lib/types";

type Props = {
  rows?: PolicyRow[];
  isLoading: boolean;
  loadError?: string;
  headingTarget?: HTMLHeadingElement | null;
  onRefresh: () => void;
  onTidyClosed: () => void;
};

type EditorState =
  | { kind: "closed" }
  | { kind: "create" }
  | { kind: "edit"; policy: Policy }
  | { kind: "duplicate"; policy: Policy };

const searchFilter: FilterFn<PolicyRow> = (row, _columnId, value) => {
  const query = String(value ?? "").toLowerCase().trim();
  if (!query) return true;
  return (
    row.original.name.toLowerCase().includes(query) ||
    row.original.description.toLowerCase().includes(query)
  );
};

const ROW_CLICK_IGNORED = new Set<string>(["actions"]);

export const AccessControlTableColumns = (
  onEdit: (row: PolicyRow) => void,
  onDuplicate: (row: PolicyRow) => void,
): ColumnDef<PolicyRow>[] => [
  {
    id: "name",
    accessorFn: (row) => row.name,
    header: ({ column }) => {
      return <DataTableHeader column={column}>Name</DataTableHeader>;
    },
    sortingFn: "text",
    meta: { minWidth: 280 },
    cell: ({ row }) => <AccessControlNameCell row={row.original} fluid={true} />,
  },
  {
    id: "enabled",
    accessorFn: (row) => row.enabled,
    filterFn: "equals",
  },
  {
    id: "sources",
    accessorFn: (row) => row.sources.length,
    sortingFn: "basic",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Sources</DataTableHeader>;
    },
    cell: ({ row }) => <AccessControlSourcesCell row={row.original} />,
  },
  {
    id: "direction",
    accessorFn: (row) => (row.bidirectional ? 1 : 0),
    sortingFn: "basic",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Direction</DataTableHeader>;
    },
    cell: ({ row }) => (
      <AccessControlDirectionCell bidirectional={row.original.bidirectional} />
    ),
  },
  {
    id: "destinations",
    accessorFn: (row) =>
      row.destinations.length + row.destinationResources.length,
    sortingFn: "basic",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Destinations</DataTableHeader>;
    },
    cell: ({ row }) => <AccessControlDestinationsCell row={row.original} />,
  },
  {
    id: "proto_ports",
    accessorFn: (row) => row.protocol,
    sortingFn: "text",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Proto & Ports</DataTableHeader>;
    },
    cell: ({ row }) => (
      <AccessControlProtoPortsCell
        protocol={row.original.protocol}
        ports={row.original.ports}
      />
    ),
  },
  {
    id: "source_group_names",
    accessorFn: (row) => row.sources.map((s) => s.name).filter(Boolean),
    filterFn: "arrIncludesSome",
  },
  {
    id: "destination_group_names",
    accessorFn: (row) => row.destinations.map((d) => d.name).filter(Boolean),
    filterFn: "arrIncludesSome",
  },
  {
    id: "protocol_filter",
    accessorFn: (row) => [row.protocol],
    filterFn: "arrIncludesSome",
  },
  {
    id: "ports_filter",
    accessorFn: (row) => row.ports.join(" "),
    filterFn: "includesString",
  },
  {
    id: "has_posture_checks",
    accessorFn: (row) => (row.postureCheckCount > 0 ? "with" : "without"),
    filterFn: "equalsString",
  },
  {
    id: "direction_filter",
    accessorFn: (row) => row.bidirectional,
    filterFn: "equals",
  },
  {
    id: "actions",
    accessorKey: "id",
    header: "",
    enableSorting: false,
    meta: { fit: true },
    cell: ({ row }) => (
      <AccessControlActionCell
        row={row.original}
        onEdit={() => onEdit(row.original)}
        onDuplicate={() => onDuplicate(row.original)}
      />
    ),
  },
];

export default function AccessControlTable({
  rows,
  isLoading,
  loadError,
  headingTarget,
  onRefresh,
  onTidyClosed,
}: Readonly<Props>) {
  const path = useLocation().pathname;

  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [
      {
        id: "name",
        desc: false,
      },
    ],
  );

  const [editor, setEditor] = useState<EditorState>({ kind: "closed" });
  const [tidyOpen, setTidyOpen] = useState(false);

  const openEdit = (row: PolicyRow) =>
    setEditor({ kind: "edit", policy: row.policy });
  const openDuplicate = (row: PolicyRow) =>
    setEditor({ kind: "duplicate", policy: row.policy });

  const columns = useMemo(
    () => AccessControlTableColumns(openEdit, openDuplicate),
    [],
  );

  const statusOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All", dotClass: "bg-nb-gray-500" },
      { value: true, label: "Enabled", dotClass: "bg-green-500" },
      { value: false, label: "Disabled", dotClass: "bg-nb-gray-700" },
    ],
    [],
  );

  const protocolOptions = useMemo<CheckboxOption<string>[]>(
    () => [
      { value: "all", label: "ALL" },
      { value: "tcp", label: "TCP" },
      { value: "udp", label: "UDP" },
      { value: "icmp", label: "ICMP" },
      { value: "netbird-ssh", label: "NetBird SSH" },
    ],
    [],
  );

  const postureOptions = useMemo<RadioOption<string | undefined>[]>(
    () => [
      { value: undefined, label: "All" },
      { value: "with", label: "With" },
      { value: "without", label: "Without" },
    ],
    [],
  );

  const directionOptions = useMemo<RadioOption<boolean | undefined>[]>(
    () => [
      { value: undefined, label: "All" },
      { value: true, label: "Bidirectional" },
      { value: false, label: "One-way" },
    ],
    [],
  );

  const tableGroups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();
    for (const row of rows || []) {
      for (const g of [...row.sources, ...row.destinations]) {
        if (g?.name && !map.has(g.name)) {
          map.set(g.name, { id: g.id, name: g.name });
        }
      }
    }
    return Array.from(map.values());
  }, [rows]);

  const filterDefs = useMemo<TableFilterDef[]>(
    () => [
      {
        id: "enabled",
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
        id: "source_group_names",
        label: "Sources",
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
      {
        id: "destination_group_names",
        label: "Destinations",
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
      {
        id: "direction_filter",
        label: "Direction",
        renderPicker: (p) => (
          <RadioPicker
            value={p.value as boolean | undefined}
            onChange={p.onChange}
            close={p.close}
            options={directionOptions}
          />
        ),
        formatChip: (v) =>
          formatRadioChip(v as boolean | undefined, directionOptions),
      },
      {
        id: "protocol_filter",
        label: "Protocol",
        renderPicker: (p) => (
          <CheckboxListPicker
            value={p.value as string[] | undefined}
            onChange={p.onChange}
            close={p.close}
            options={protocolOptions}
          />
        ),
        formatChip: (v) =>
          formatCheckboxChip(
            v as string[] | undefined,
            protocolOptions,
            "protocols",
          ),
      },
      {
        id: "ports_filter",
        label: "Port",
        renderPicker: (p) => (
          <TextInputPicker
            value={p.value as string | undefined}
            onChange={p.onChange}
            close={p.close}
            placeholder={"e.g. 443"}
          />
        ),
        formatChip: (v) => formatTextChip(v as string | undefined),
      },
      {
        id: "has_posture_checks",
        label: "Posture Checks",
        renderPicker: (p) => (
          <RadioPicker
            value={p.value as string | undefined}
            onChange={p.onChange}
            close={p.close}
            options={postureOptions}
          />
        ),
        formatChip: (v) =>
          formatRadioChip(v as string | undefined, postureOptions),
      },
    ],
    [
      statusOptions,
      protocolOptions,
      postureOptions,
      directionOptions,
      tableGroups,
    ],
  );

  const noPolicies = !rows || rows.length === 0;
  const addPolicyButton = (
    <Button
      variant={"primary"}
      onClick={() => setEditor({ kind: "create" })}
      data-testid="open-add-policy"
    >
      <PlusCircle size={16} />
      Add Policy
    </Button>
  );

  return (
    <>
      <AccessControlModal
        open={editor.kind !== "closed"}
        onOpenChange={(open) => {
          if (!open) setEditor({ kind: "closed" });
        }}
        policy={editor.kind === "edit" ? editor.policy : undefined}
        duplicateOf={editor.kind === "duplicate" ? editor.policy : undefined}
      />
      {tidyOpen && (
        <TidyNamesModal
          onClose={() => {
            setTidyOpen(false);
            onTidyClosed();
          }}
        />
      )}
      <DataTable
        id="access-control"
        showColumnSettings
        headingTarget={headingTarget}
        isLoading={isLoading}
        inset={false}
        keepFiltersInLocalStorage={false}
        text={"Access Control Policies"}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        showResetFilterButton={false}
        columns={columns}
        globalFilterFn={searchFilter}
        paginationPaddingClassName={"px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"}
        noResultsTitle={"No Policies"}
        noResultsDescription={"No policies match your filters."}
        aboveTable={(table) => (
          <TableFilterChips table={table} filters={filterDefs} />
        )}
        columnVisibility={{
          enabled: false,
          source_group_names: false,
          destination_group_names: false,
          protocol_filter: false,
          ports_filter: false,
          has_posture_checks: false,
          direction_filter: false,
        }}
        cellClassName={(cell) =>
          !cell.row.original.enabled && cell.column.id !== "actions"
            ? "opacity-50"
            : ""
        }
        data={rows}
        onRowClick={(row, cell) => {
          if (ROW_CLICK_IGNORED.has(cell)) return;
          openEdit(row.original);
        }}
        mobileRows={(table) => (
          <PolicyCards
            table={table}
            onEdit={openEdit}
            onDuplicate={openDuplicate}
          />
        )}
        searchPlaceholder={"Search by name and description..."}
        getStartedCard={
          <GetStartedTest
            icon={
              <SquareIcon
                icon={
                  loadError !== undefined ? (
                    <AlertTriangle size={20} className={"text-nb-gray-200"} />
                  ) : (
                    <AccessControlIcon
                      className={"fill-nb-gray-200"}
                      size={20}
                    />
                  )
                }
                color={"gray"}
                size={"large"}
              />
            }
            title={
              loadError !== undefined
                ? "Couldn't Load Policies"
                : "Create New Policy"
            }
            description={
              loadError !== undefined
                ? `The policy list couldn't be loaded (${loadError}). Refresh to try again.`
                : "It looks like you don't have any policies yet. Policies can allow connections by specific protocol and ports."
            }
            button={
              loadError !== undefined ? (
                <Button variant={"primary"} onClick={onRefresh}>
                  <RefreshCcw size={14} />
                  Refresh
                </Button>
              ) : (
                <div className={"flex gap-4 items-center justify-center"}>
                  {addPolicyButton}
                </div>
              )
            }
            learnMore={
              loadError !== undefined ? undefined : (
                <>
                  Learn more about
                  <InlineLink
                    href={
                      "https://docs.netbird.io/how-to/manage-network-access"
                    }
                    target={"_blank"}
                  >
                    Access Controls
                    <ExternalLinkIcon size={12} />
                  </InlineLink>
                </>
              )
            }
          />
        }
        rightSide={() => (
          <>
            {!noPolicies && (
              <div className={"flex ml-auto gap-3 items-center flex-wrap"}>
                <Button
                  variant={"secondary"}
                  onClick={() => setTidyOpen(true)}
                  title={
                    "Rename resource policies to match the naming template (Settings → General)"
                  }
                  data-testid="open-tidy-names"
                >
                  <Wand2 size={16} />
                  Tidy Names
                </Button>
                {addPolicyButton}
              </div>
            )}
          </>
        )}
      >
        {(table) => {
          return (
            <>
              <TableFiltersButton
                table={table}
                filters={filterDefs}
                disabled={noPolicies}
              />

              <DataTableRowsPerPage table={table} disabled={noPolicies} />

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
    </>
  );
}
