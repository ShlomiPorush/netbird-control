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
import NoResults from "@nb/components/ui/NoResults";
import { ColumnDef, SortingState } from "@tanstack/react-table";
import {
  AlertTriangle,
  ExternalLinkIcon,
  PlusCircle,
  RefreshCcw,
} from "lucide-react";
import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useLocalStorage } from "@nb/hooks/useLocalStorage";
import { DNS_ZONE_DOCS_LINK, DNSZone } from "@nb/interfaces/DNS";
import { useDNSZones } from "@nb/modules/dns/zones/DNSZonesProvider";
import DNSRecordsTable from "@nb/modules/dns/zones/records/DNSRecordsTable";
import { DNSZonesActionCell } from "@nb/modules/dns/zones/table/DNSZonesActionCell";
import { DNSZonesGroupCell } from "@nb/modules/dns/zones/table/DNSZonesGroupCell";
import { DNSZonesNameCell } from "@nb/modules/dns/zones/table/DNSZonesNameCell";
import { DNSZonesRecordsCell } from "@nb/modules/dns/zones/table/DNSZonesRecordsCell";
import { DNSZonesSearchDomainCell } from "@nb/modules/dns/zones/table/DNSZonesSearchDomainCell";
import { Group } from "@nb/interfaces/Group";
import DNSZoneIcon from "@nb/assets/icons/DNSZoneIcon";
import { groupsForIds, useGroupOptions } from "@/components/dns/groupPicker";

export const DNSZonesColumns: ColumnDef<DNSZone>[] = [
  {
    accessorKey: "domain",
    header: ({ column }) => (
      <DataTableHeader column={column}>Zone</DataTableHeader>
    ),
    sortingFn: "text",
    meta: { minWidth: 240 },
    cell: ({ row }) => <DNSZonesNameCell zone={row.original} fluid={true} />,
  },
  {
    accessorKey: "enabled",
  },
  {
    id: "records",
    accessorFn: (zone) => zone.records?.length ?? 0,
    header: ({ column }) => (
      <DataTableHeader column={column}>Records</DataTableHeader>
    ),
    sortingFn: "basic",
    cell: ({ row }) => <DNSZonesRecordsCell zone={row.original} />,
  },
  {
    accessorKey: "distribution_groups",
    header: ({ column }) => (
      <DataTableHeader column={column}>Groups</DataTableHeader>
    ),
    cell: ({ row }) => <DNSZonesGroupCell zone={row.original} />,
  },
  {
    id: "group_names_filter",
    accessorFn: (row) =>
      ((row as DNSZone & { _group_names?: string[] })._group_names) ?? [],
    filterFn: "arrIncludesSome",
  },
  {
    accessorKey: "enable_search_domain",
    header: ({ column }) => (
      <DataTableHeader column={column}>Search Domain</DataTableHeader>
    ),
    meta: { fit: true },
    cell: ({ row }) => <DNSZonesSearchDomainCell zone={row.original} />,
  },
  {
    accessorKey: "id",
    header: () => "",
    meta: { fit: true },
    cell: ({ row }) => <DNSZonesActionCell zone={row.original} />,
  },
  {
    id: "searchString",
    accessorFn: (row) => {
      return [
        row?.groups_search,
        row?.name,
        row?.domain,
        row?.records?.map((r) => r.name).join(""),
        row?.records?.map((r) => r.content).join(""),
        row?.records?.map((r) => r.type).join(""),
      ]?.join("");
    },
  },
];

type Props = {
  isLoading: boolean;
  data?: DNSZone[];
  headingTarget?: HTMLHeadingElement | null;
  isGroupPage?: boolean;
  distributionGroups?: Group[];
  loadError?: string;
  onRefresh: () => void;
};

export default function DNSZonesTable({
  data,
  isLoading,
  headingTarget,
  isGroupPage = false,
  distributionGroups,
  loadError,
  onRefresh,
}: Props) {
  const path = useLocation().pathname;
  const groups = useGroupOptions();

  const [sorting, setSorting] = useLocalStorage<SortingState>(
    "netbird-table-sort" + path,
    [
      {
        id: "domain",
        desc: true,
      },
      {
        id: "id",
        desc: true,
      },
    ],
    !isGroupPage,
  );

  const zonesWithGroups = useMemo(() => {
    return (
      data?.map((zone) => {
        const groupNames = groupsForIds(
          zone?.distribution_groups ?? [],
          groups,
        ).map((g) => g.name);
        return {
          ...zone,
          _group_names: groupNames,
          groups_search: groupNames.join(""),
        } as DNSZone & { _group_names: string[] };
      }) ?? []
    );
  }, [data, groups]);

  const tableGroups = useMemo(() => {
    const map = new Map<string, { id?: string; name: string }>();
    for (const zone of zonesWithGroups) {
      for (const name of zone._group_names ?? []) {
        if (name && !map.has(name)) map.set(name, { name });
      }
    }
    return Array.from(map.values());
  }, [zonesWithGroups]);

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
    <DataTable
      id={isGroupPage ? "group-dns-zones" : "dns-zones"}
      showColumnSettings
      headingTarget={headingTarget}
      isLoading={isLoading}
      text={"DNS Zones"}
      sorting={sorting}
      setSorting={setSorting}
      columns={DNSZonesColumns}
      data={zonesWithGroups}
      useRowId={true}
      wrapperComponent={isGroupPage ? Card : undefined}
      wrapperProps={isGroupPage ? { className: "mt-6 w-full" } : undefined}
      paginationPaddingClassName={isGroupPage ? "px-0 pt-8" : undefined}
      tableClassName={isGroupPage ? "mt-0 mb-2" : undefined}
      inset={false}
      minimal={isGroupPage}
      keepStateInLocalStorage={!isGroupPage}
      initialPageSize={25}
      showResetFilterButton={false}
      searchPlaceholder={"Search by domain, ip, content or group..."}
      aboveTable={(table) => (
        <TableFilterChips table={table} filters={filterDefs} />
      )}
      columnVisibility={{
        searchString: false,
        group_names_filter: false,
        enabled: false,
      }}
      renderExpandedRow={(zone) => {
        const hasRecords = (zone?.records?.length ?? 0) > 0;
        if (!hasRecords) return;
        return (
          <div className={"w-0 min-w-full"}>
            <DNSRecordsTable zone={zone} />
            <div className={"h-2 w-full bg-nb-gray-960"}></div>
          </div>
        );
      }}
      getStartedCard={
        isGroupPage ? (
          <NoResults
            icon={<DNSZoneIcon className={"fill-nb-gray-200"} size={24} />}
            className={"py-4"}
            contentClassName={"max-w-lg"}
            title={"This group is not used within any zones yet"}
            description={
              "Assign this group as a distribution group in your zones to see them listed here."
            }
          >
            <div className={"gap-x-4 flex items-center justify-center mt-4"}>
              <AddZoneButton distributionGroups={distributionGroups} />
            </div>
          </NoResults>
        ) : loadError !== undefined ? (
          <GetStartedTest
            icon={
              <SquareIcon
                icon={<AlertTriangle size={20} className={"text-nb-gray-200"} />}
                color={"gray"}
                size={"large"}
              />
            }
            title={"Couldn't Load Zones"}
            description={`The zone list couldn't be loaded (${loadError}). Refresh to try again.`}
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
                icon={<DNSZoneIcon className={"fill-nb-gray-200"} size={24} />}
                color={"gray"}
                size={"large"}
              />
            }
            title={"Create New Zone"}
            description={
              "It looks like you don't have any zones. Control domain name resolution for your network by adding a zone."
            }
            button={
              <div className={"gap-x-4 flex items-center justify-center"}>
                <AddZoneButton distributionGroups={distributionGroups} />
              </div>
            }
            learnMore={
              <>
                Learn more about
                <InlineLink href={DNS_ZONE_DOCS_LINK} target={"_blank"}>
                  DNS Zones
                  <ExternalLinkIcon size={12} />
                </InlineLink>
              </>
            }
          />
        )
      }
      rightSide={() => (
        <>
          {data && data?.length > 0 && (
            <div className={"gap-x-4 ml-auto flex"}>
              <AddZoneButton distributionGroups={distributionGroups} />
            </div>
          )}
        </>
      )}
    >
      {(table) => (
        <>
          <TableFiltersButton
            table={table}
            filters={filterDefs}
            disabled={data?.length == 0}
          />
          <DataTableRefreshButton
            isDisabled={data?.length == 0}
            onClick={onRefresh}
          />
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
  );
}

type AddZoneButtonProps = {
  distributionGroups?: Group[];
};

const AddZoneButton = ({ distributionGroups }: AddZoneButtonProps) => {
  const { busy, openZoneModal } = useDNSZones();

  return (
    <Button
      variant={"primary"}
      className={""}
      disabled={busy}
      onClick={() => openZoneModal(undefined, distributionGroups)}
      data-testid="add-dns-zone"
    >
      <PlusCircle size={16} />
      Add Zone
    </Button>
  );
};
