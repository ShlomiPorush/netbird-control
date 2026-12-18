// Modified by netbird-control on 2026-12-18. See NOTICE.md.
import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import InlineLink from "@nb/components/InlineLink";
import SquareIcon from "@nb/components/SquareIcon";
import { DataTable } from "@nb/components/table/DataTable";
import DataTableHeader from "@nb/components/table/DataTableHeader";
import DataTableRefreshButton from "@nb/components/table/DataTableRefreshButton";
import DataTableResetFilterButton from "@nb/components/table/DataTableResetFilterButton";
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
import GetStartedTest from "@nb/components/ui/GetStartedTest";
import { useIsMutating } from "@tanstack/react-query";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  AlertTriangle,
  ExternalLinkIcon,
  PlusCircle,
  RefreshCcw,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import DNSIcon from "@nb/assets/icons/DNSIcon";
import NoResults from "@nb/components/ui/NoResults";
import { useLocalStorage } from "@nb/hooks/useLocalStorage";
import { Group } from "@nb/interfaces/Group";
import { NameserverGroup } from "@nb/interfaces/Nameserver";
import NameserverModal from "@nb/modules/dns/nameservers/NameserverModal";
import NameserverTemplateModal from "@nb/modules/dns/nameservers/NameserverTemplateModal";
import NameserverActionCell from "@nb/modules/dns/nameservers/table/NameserverActionCell";
import NameserverDistributionGroupsCell from "@nb/modules/dns/nameservers/table/NameserverDistributionGroupsCell";
import NameserverMatchDomainsCell from "@nb/modules/dns/nameservers/table/NameserverMatchDomainsCell";
import NameserverNameCell from "@nb/modules/dns/nameservers/table/NameserverNameCell";
import NameserverNameserversCell from "@nb/modules/dns/nameservers/table/NameserverNameserversCell";
import { groupsForIds, useGroupOptions } from "@/components/dns/groupPicker";
import { NAMESERVER_WRITE_KEY } from "@/lib/mutations";

export const NameserverGroupTableColumns: ColumnDef<NameserverGroup>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Name</DataTableHeader>;
    },
    sortingFn: "text",
    meta: { minWidth: 240 },
    cell: ({ row }) => <NameserverNameCell ns={row.original} fluid={true} />,
  },
  {
    accessorKey: "description",
    sortingFn: "text",
  },
  {
    id: "domain_list",
    accessorFn: (row) => row.domains?.map((d) => d).join(", "),
  },
  {
    id: "ns_list",
    accessorFn: (row) => row.nameservers?.map((n) => n.ip).join(", "),
  },
  {
    accessorKey: "enabled",
    sortingFn: "basic",
  },
  {
    accessorFn: (row) => row.domains?.length || 0,
    id: "domains",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Match Domains</DataTableHeader>;
    },
    cell: ({ row }) => <NameserverMatchDomainsCell ns={row.original} />,
  },
  {
    accessorFn: (row) => row.nameservers?.length || 0,
    id: "nameservers",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Nameservers</DataTableHeader>;
    },
    cell: ({ row }) => <NameserverNameserversCell ns={row.original} />,
  },
  {
    accessorFn: (row) => row.groups?.length || 0,
    id: "groups",
    header: ({ column }) => {
      return <DataTableHeader column={column}>Groups</DataTableHeader>;
    },
    cell: ({ row }) => <NameserverDistributionGroupsCell ns={row.original} />,
  },
  {
    id: "group_names_filter",
    accessorFn: (row) =>
      ((row as NameserverGroup & { _group_names?: string[] })._group_names) ??
      [],
    filterFn: "arrIncludesSome",
  },
  {
    accessorKey: "id",
    header: "",
    meta: { fit: true },
    cell: ({ cell }) => <NameserverActionCell ns={cell.row.original} />,
  },
];

type Props = {
  nameserverGroups?: NameserverGroup[];
  isLoading?: boolean;
  headingTarget?: HTMLHeadingElement | null;
  isGroupPage?: boolean;
  distributionGroups?: Group[];
  loadError?: string;
  onRefresh: () => void;
};

export default function NameserverGroupTable({
  nameserverGroups,
  isLoading,
  headingTarget,
  isGroupPage,
  distributionGroups,
  loadError,
  onRefresh,
}: Readonly<Props>) {
  const path = useLocation().pathname;
  const groups = useGroupOptions();

  const nameserverGroupsWithNames = useMemo(() => {
    if (!nameserverGroups) return [];
    return nameserverGroups.map((ns) => ({
      ...ns,
      _group_names: groupsForIds(ns.groups ?? [], groups).map((g) => g.name),
    }));
  }, [nameserverGroups, groups]);

  const tableGroups = useMemo(() => {
    const map = new Map<string, { id?: string; name: string }>();
    for (const ns of nameserverGroupsWithNames) {
      for (const name of ns._group_names) {
        if (name && !map.has(name)) map.set(name, { name });
      }
    }
    return Array.from(map.values());
  }, [nameserverGroupsWithNames]);

  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [
      {
        id: "name",
        desc: true,
      },
    ],
    !isGroupPage,
  );

  const [editModal, setEditModal] = useState(false);
  const [currentRow, setCurrentRow] = useState<NameserverGroup>();
  const [currentCellClicked, setCurrentCellClicked] = useState("");
  const [addModal, setAddModal] = useState(false);
  const writing = useIsMutating({ mutationKey: NAMESERVER_WRITE_KEY }) > 0;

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
        id: "group_names_filter",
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
    ],
    [statusOptions, tableGroups],
  );

  return (
    <>
      <NameserverTemplateModal
        open={addModal}
        onOpenChange={setAddModal}
        distributionGroups={distributionGroups}
      />
      {editModal && currentRow && (
        <NameserverModal
          preset={currentRow}
          open={editModal}
          onOpenChange={setEditModal}
          cell={currentCellClicked}
        />
      )}
      <DataTable
        id={isGroupPage ? "group-nameservers" : "nameservers"}
        showColumnSettings
        headingTarget={headingTarget}
        isLoading={isLoading}
        text={"Nameservers"}
        sorting={sorting}
        setSorting={setSorting}
        wrapperComponent={isGroupPage ? Card : undefined}
        wrapperProps={isGroupPage ? { className: "mt-6 w-full" } : undefined}
        paginationPaddingClassName={isGroupPage ? "px-0 pt-8" : undefined}
        tableClassName={isGroupPage ? "mt-0" : undefined}
        inset={false}
        minimal={isGroupPage}
        showSearchAndFilters={isGroupPage}
        keepStateInLocalStorage={!isGroupPage}
        initialPageSize={25}
        showResetFilterButton={false}
        aboveTable={(table) => (
          <TableFilterChips table={table} filters={filterDefs} />
        )}
        columnVisibility={{
          description: false,
          domain_list: false,
          ns_list: false,
          group_names_filter: false,
          enabled: false,
        }}
        onRowClick={(row, cell) => {
          if (writing) return;
          setCurrentRow(row.original);
          setEditModal(true);
          setCurrentCellClicked(cell);
        }}
        columns={NameserverGroupTableColumns}
        data={nameserverGroupsWithNames}
        searchPlaceholder={"Search by name, domains or nameservers..."}
        getStartedCard={
          isGroupPage ? (
            <NoResults
              icon={<DNSIcon className={"fill-nb-gray-200"} size={20} />}
              className={"py-4"}
              title={"This group is not used within any nameservers yet"}
              description={
                "Assign this group as a distribution group in your nameservers to see them listed here."
              }
            >
              <Button
                variant={"primary"}
                className={"mt-4"}
                onClick={() => setAddModal(true)}
              >
                <PlusCircle size={16} />
                Add Nameserver
              </Button>
            </NoResults>
          ) : (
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
              title={"Couldn't Load Nameservers"}
              description={`The nameserver list couldn't be loaded (${loadError}). Refresh to try again.`}
              button={
                <Button variant={"primary"} onClick={onRefresh}>
                  <RefreshCcw size={14} />
                  Refresh
                </Button>
              }
            />
            ) : (
            <GetStartedTest
              icon={
                <SquareIcon
                  icon={<DNSIcon className={"fill-nb-gray-200"} size={20} />}
                  color={"gray"}
                  size={"large"}
                />
              }
              title={"Create Nameserver"}
              description={
                "It looks like you don't have any nameservers. Get started by adding one to your network. Select a predefined or add your custom nameservers."
              }
              button={
                <div className={"flex flex-col"}>
                  <div>
                    <Button
                      variant={"primary"}
                      className={""}
                      data-testid="open-add-nameserver"
                      onClick={() => setAddModal(true)}
                    >
                      <PlusCircle size={16} />
                      Add Nameserver
                    </Button>
                  </div>
                </div>
              }
              learnMore={
                <>
                  Learn more about
                  <InlineLink
                    href={
                      "https://docs.netbird.io/how-to/manage-dns-in-your-network"
                    }
                    target={"_blank"}
                  >
                    DNS
                    <ExternalLinkIcon size={12} />
                  </InlineLink>
                </>
              }
            />
            )
          )
        }
        rightSide={() => (
          <>
            {nameserverGroups && nameserverGroups?.length > 0 && (
              <Button
                variant={"primary"}
                className={"ml-auto"}
                data-testid="open-add-nameserver"
                onClick={() => setAddModal(true)}
              >
                <PlusCircle size={16} />
                Add Nameserver
              </Button>
            )}
          </>
        )}
      >
        {(table) => (
          <>
            <TableFiltersButton
              table={table}
              filters={filterDefs}
              disabled={nameserverGroups?.length == 0}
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
        )}
      </DataTable>
    </>
  );
}
