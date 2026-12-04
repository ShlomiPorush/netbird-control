// Modified by netbird-control on 2026-12-03. See NOTICE.md.
import InlineLink from "@nb/components/InlineLink";
import { SmallBadge } from "@nb/components/ui/SmallBadge";
import { ExternalLinkIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { DateRange } from "react-day-picker";
import ActivityIcon from "@nb/assets/icons/ActivityIcon";
import PageContainer from "@nb/layouts/PageContainer";
import ActivityDescription, {
  type CountryName,
} from "@nb/modules/activity/ActivityDescription";
import { ActivityEntryRow } from "@nb/modules/activity/ActivityEntryRow";
import ActivityTypeIcon from "@nb/modules/activity/ActivityTypeIcon";
import { getColorFromCode } from "@nb/modules/activity/utils";
import { AuditDataTable, AuditPager } from "@/components/audit/AuditDataTable";
import {
  AuditEmptyCard,
  AuditPageHeader,
  MetaRows,
  metaEntries,
  RawButton,
  ToolbarSelect,
  useAuditBody,
} from "@/components/audit/AuditShared";
import { DateRangePicker } from "@/components/logs/DateRangePicker";
import { RawModal } from "@/components/logs/RawModal";
import { Pagination } from "@/components/common/Pagination";
import {
  NB_CATEGORIES,
  NETBIRD_EVENT_SORTS,
  NEWEST_FIRST,
  rangeParams,
  sortChoiceParams,
} from "@/lib/auditPages";
import { formatTimestamp, formatUserId } from "@/lib/logfmt";
import { useNetbirdRefresh } from "@/lib/mutations";
import {
  initiatorEmail,
  initiatorName,
  safeExternalUrl,
  toNetbirdActivity,
} from "@/lib/netbirdActivity";
import { type LogParams, useAdminLogs, useCountries } from "@/lib/queries";
import type { AdminEvent, UserRef } from "@/lib/types";
import { useSearchText } from "@/lib/useSearchText";

type Row = { id: string; ev: AdminEvent };

const BADGE_SHAPE =
  "text-[10px] py-[0.2rem] px-1.5 rounded-full leading-none -top-0";

function SourceBadge({ viaApp }: { viaApp: boolean }) {
  return viaApp ? (
    <span
      className="flex items-center"
      title="Performed by this app through its NetBird API token"
      data-testid="source-badge"
    >
      <SmallBadge text="Via App" variant="netbird" className={BADGE_SHAPE} />
    </span>
  ) : (
    <span
      className="flex items-center"
      title="Performed directly in NetBird (dashboard or another API client)"
      data-testid="source-badge"
    >
      <span
        className={`${BADGE_SHAPE} relative border border-nb-gray-800 bg-nb-gray-900 text-nb-gray-400`}
      >
        NetBird
      </span>
    </span>
  );
}

function NetbirdEventEntry({
  ev,
  users,
  appUserId,
  countryName,
  onRaw,
}: {
  ev: AdminEvent;
  users: Record<string, UserRef>;
  appUserId: string;
  countryName: CountryName;
  onRaw: (ev: AdminEvent) => void;
}) {
  const { event, visualCode, sentence } = useMemo(
    () => toNetbirdActivity(ev, users),
    [ev, users],
  );
  const id = event.initiator_id;
  const link = safeExternalUrl(ev.reference);
  const external = !!(ev.meta as Record<string, unknown> | undefined)?.external;
  return (
    <ActivityEntryRow
      testId="netbird-event"
      icon={<ActivityTypeIcon code={visualCode} size={16} />}
      color={visualCode ? getColorFromCode(visualCode) : "blue-darker"}
      user={{
        id,
        name: initiatorName(ev, users),
        email: initiatorEmail(ev, users) || undefined,
      }}
      time={formatTimestamp(ev.timestamp)}
      badges={
        <>
          <SourceBadge viaApp={!!appUserId && id === appUserId} />
          {external && (
            <span className="flex items-center">
              <SmallBadge text="External" variant="sky" className={BADGE_SHAPE} />
            </span>
          )}
        </>
      }
      subline={
        <div className="text-[0.72rem] font-mono text-nb-gray-500 truncate mt-0.5">
          {id ? formatUserId(id) : "-"}
        </div>
      }
      actions={
        <>
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-netbird hover:underline"
              data-testid="audit-open"
            >
              Open
              <ExternalLinkIcon size={12} />
            </a>
          )}
          <RawButton onClick={() => onRaw(ev)} />
        </>
      }
      description={
        <span data-sentence={sentence ? "true" : "false"} className="contents">
          <ActivityDescription event={event} countryName={countryName} />
        </span>
      }
      details={<MetaRows meta={metaEntries(ev.meta)} />}
    />
  );
}

export default function Activity() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [range, setRange] = useState<DateRange | undefined>(undefined);
  const [sort, setSort] = useState(NEWEST_FIRST);
  const [raw, setRaw] = useState<AdminEvent | null>(null);

  const params = useMemo<LogParams>(
    () => ({
      page,
      per_page: perPage,
      search: search || undefined,
      category: category || undefined,
      ...rangeParams(range),
      ...sortChoiceParams(sort),
    }),
    [page, perPage, search, category, range, sort],
  );
  const query = useAdminLogs(params);
  const refresh = useNetbirdRefresh();

  const countries = useCountries().data;
  const countryName = useMemo<CountryName>(() => {
    const names = new Map(
      (countries || []).map((c) => [c.country_code.toUpperCase(), c.country_name]),
    );
    return (code) => names.get((code || "").toUpperCase());
  }, [countries]);

  const users = useMemo(() => query.data?.users || {}, [query.data]);
  const appUserId = query.data?.appUserId || "";
  const rows = useMemo<Row[]>(
    () =>
      (query.data?.events || []).map((ev, i) => ({
        id: ev.id != null && ev.id !== "" ? String(ev.id) : `row-${i}`,
        ev,
      })),
    [query.data],
  );
  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      {
        id: "entry",
        accessorFn: () => "",
        enableSorting: false,
        cell: ({ row }) => (
          <NetbirdEventEntry
            ev={row.original.ev}
            users={users}
            appUserId={appUserId}
            countryName={countryName}
            onRaw={setRaw}
          />
        ),
      },
    ],
    [users, appUserId, countryName],
  );

  const hasFilters = !!search || !!range || !!category;
  const body = useAuditBody({
    query,
    rowCount: rows.length,
    hasFilters,
    loaderLabel: "Loading Events…",
    noun: "events",
    emptyCard: (
      <AuditEmptyCard
        icon={<ActivityIcon size={20} className="fill-nb-gray-200" />}
        title="No Admin Events Found"
        description="Try adjusting your search or date range."
      />
    ),
  });

  const firstPage = () => setPage(1);
  const searchText = useSearchText((value) => {
    setSearch(value);
    setPage(1);
  });
  const onPerPage = useCallback((n: number) => {
    setPerPage(n);
    setPage(1);
  }, []);
  const onReset = () => {
    searchText.clear();
    setSearch("");
    setCategory("");
    setRange(undefined);
    firstPage();
  };

  return (
    <PageContainer>
      <AuditPageHeader title="NetBird Events">
        Audit configuration changes, access policy updates, and peer
        registration and login events across your network.{" "}
        <InlineLink
          href={"https://docs.netbird.io/how-to/audit-events-logging"}
          target={"_blank"}
        >
          Learn more
          <ExternalLinkIcon size={12} />
        </InlineLink>
      </AuditPageHeader>
      <AuditDataTable
        timeline={true}
        text="NetBird Events"
        rows={body.showRows ? rows : []}
        columns={columns}
        perPage={perPage}
        onPerPage={onPerPage}
        search={searchText.text}
        onSearch={searchText.setText}
        searchPlaceholder="Search admin events…"
        hasFilters={body.tableHasFilters}
        resetActive={hasFilters || !!searchText.text}
        onReset={onReset}
        onRefresh={() => {
          refresh.mutateAsync().catch(() => undefined);
        }}
        isRefreshing={refresh.isPending || query.isFetching}
        toolbarStart={
          <>
            <ToolbarSelect
              testId="audit-category"
              width={200}
              value={category}
              onChange={(v) => {
                setCategory(v);
                firstPage();
              }}
              options={NB_CATEGORIES}
            />
            <div className="nb-legacy">
              <DateRangePicker
                value={range}
                onChange={(r) => {
                  setRange(r);
                  firstPage();
                }}
              />
            </div>
            <ToolbarSelect
              testId="audit-sort"
              width={190}
              value={sort}
              onChange={(v) => {
                setSort(v);
                firstPage();
              }}
              options={NETBIRD_EVENT_SORTS}
            />
          </>
        }
        aboveRows={body.aboveRows}
        getStartedCard={body.getStartedCard}
        pager={
          body.showRows && (
            <AuditPager>
              <Pagination
                page={page}
                totalPages={Math.max(
                  Math.ceil((query.data?.total || 0) / perPage),
                  1,
                )}
                onPage={setPage}
                total={query.data?.total}
                totalCapped={query.data?.totalCapped}
                label="events"
              />
            </AuditPager>
          )
        }
      />
      <RawModal data={raw} onClose={() => setRaw(null)} />
    </PageContainer>
  );
}
