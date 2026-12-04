// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import SquareIcon from "@nb/components/SquareIcon";
import GetStartedTest from "@nb/components/ui/GetStartedTest";
import {
  type ColumnFiltersState,
  functionalUpdate,
  type Updater,
} from "@tanstack/react-table";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLinkIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import ReverseProxyIcon from "@nb/assets/icons/ReverseProxyIcon";
import PageContainer from "@nb/layouts/PageContainer";
import ReverseProxyEventsTable, {
  type EventColumnContext,
} from "@nb/modules/reverse-proxy/events/ReverseProxyEventsTable";
import type { UserOption } from "@nb/components/table/filters/UsersPicker";
import { DateRangePicker } from "@/components/logs/DateRangePicker";
import { RawModal } from "@/components/logs/RawModal";
import {
  type LogsView,
  LogsViewToggle,
  useProxyLogFilterDefs,
} from "@/components/proxy/ProxyLogsFilters";
import {
  ProxyLogsSummary,
  type SummaryRow,
} from "@/components/proxy/ProxyLogsSummary";
import { LogLoader, useSettledDelay } from "@/components/common/LogLoader";
import { Pagination } from "@/components/common/Pagination";
import { api } from "@/lib/api";
import {
  changeLogFilters,
  clampPageIndex,
  closeLogPair,
  LOG_FILTER,
  logFiltersFromColumns,
  NO_LOG_FILTERS,
  openLogPair,
  viewLogFilters,
} from "@/lib/proxyPages";
import {
  useCountries,
  useProxyAccessLogs,
  useProxyLogsSummary,
  useProxyLogUsers,
  useReverseProxyStatus,
} from "@/lib/queries";
import type { ProxyAccessLog } from "@/lib/types";
import { useDebounced } from "@/lib/useDebounced";

const REVERSE_PROXY_EVENTS_DOCS_LINK =
  "https://docs.netbird.io/manage/reverse-proxy/access-logs";

export default function ReverseProxyLogsPage() {
  const qc = useQueryClient();

  const [view, setView] = useState<LogsView>("summary");
  const [search, setSearch] = useState("");
  const [filterState, setFilterState] = useState(NO_LOG_FILTERS);
  const columnFilters: ColumnFiltersState = viewLogFilters(filterState, view);
  const [range, setRange] = useState<DateRange | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [raw, setRaw] = useState<ProxyAccessLog | null>(null);

  const location = useDebounced(
    String(
      columnFilters.find((f) => f.id === LOG_FILTER.location)?.value ?? "",
    ),
  );
  const filters = useMemo(
    () =>
      logFiltersFromColumns(columnFilters, location, {
        from: range?.from?.toISOString(),
        to: range?.to?.toISOString(),
      }),
    [columnFilters, location, range],
  );
  const hasFilters = !!search || columnFilters.length > 0 || !!range;

  const logsQ = useProxyAccessLogs(
    page,
    perPage,
    search,
    filters,
    view === "detailed",
  );
  const summaryQ = useProxyLogsSummary(search, filters, view === "summary");

  const totalPages = logsQ.data?.total_pages ?? 1;
  useEffect(() => {
    if (!logsQ.data) return;
    const clamped =
      clampPageIndex(page - 1, logsQ.data.total, logsQ.data.per_page || perPage) + 1;
    if (clamped !== page) setPage(clamped);
  }, [logsQ.data, page, perPage]);

  const usersQ = useProxyLogUsers();
  const users = useMemo<UserOption[]>(
    () =>
      (usersQ.data || []).map((u) => ({
        id: u.user_id,
        name: u.display_name || u.user_id,
        email: u.email || "",
      })),
    [usersQ.data],
  );
  const { menu, chips } = useProxyLogFilterDefs(users);

  const services = useReverseProxyStatus().data?.services;
  const countries = useCountries().data;
  const columnContext = useMemo<EventColumnContext>(() => {
    const listenPorts = new Map<string, number>();
    for (const s of services || []) {
      if (s.listenPort) listenPorts.set(s.id, s.listenPort);
    }
    const names = new Map(
      (countries || []).map((c) => [c.country_code, c.country_name]),
    );
    return {
      listenPorts,
      countryName: (code: string) => names.get(code) ?? code,
    };
  }, [services, countries]);

  const summaryRows = useMemo<SummaryRow[]>(
    () =>
      (summaryQ.data?.rows || []).map((r) => ({
        ...r,
        id: `${r.serviceId}|${r.userId}`,
      })),
    [summaryQ.data],
  );

  const onSearch = useCallback((value: string) => {
    setSearch(value);
    setPage(1);
  }, []);
  const onColumnFiltersChange = useCallback(
    (next: Updater<ColumnFiltersState>) => {
      setFilterState((s) =>
        changeLogFilters(s, view, functionalUpdate(next, viewLogFilters(s, view))),
      );
      setPage(1);
    },
    [view],
  );
  const onPerPage = useCallback((n: number) => {
    setPerPage(n);
    setPage(1);
  }, []);
  const onResetFilters = () => {
    setSearch("");
    setFilterState(NO_LOG_FILTERS);
    setRange(undefined);
    setPage(1);
  };
  const changeView = (next: LogsView) => {
    if (next === "summary") setFilterState(closeLogPair);
    setPage(1);
    setView(next);
  };
  const onDrill = (row: SummaryRow) => {
    setFilterState((s) => openLogPair(s, row));
    setPage(1);
    setView("detailed");
  };
  const onRefresh = async () => {
    await api.post("/api/reverse-proxy-logs/sync", {}).catch(() => undefined);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["reverse-proxy-logs"] }),
      qc.invalidateQueries({ queryKey: ["reverse-proxy-logs-summary"] }),
      qc.invalidateQueries({ queryKey: ["reverse-proxy-service-stats"] }),
    ]);
  };

  const toolbarStart = (
    <>
      <LogsViewToggle view={view} onChange={changeView} />
      <div className={"nb-legacy"}>
        <DateRangePicker
          value={range}
          onChange={(r) => {
            setRange(r);
            setPage(1);
          }}
        />
      </div>
    </>
  );

  const logs = logsQ.data?.logs ?? [];
  const loader = useSettledDelay(
    view === "detailed" ? logsQ.isLoading : summaryQ.isLoading,
  );
  const notAvailable =
    view === "detailed" && !!logsQ.data && !logsQ.data.available && !logs.length;

  return (
    <PageContainer>
      <div className="p-default py-6">
        <h1>Access Logs</h1>
        <Paragraph>
          View access logs for your reverse proxy services, including allowed
          and denied requests.{" "}
          <InlineLink href={REVERSE_PROXY_EVENTS_DOCS_LINK} target="_blank">
            Learn more <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>

      {loader.visible ? (
        <div className={"nb-legacy"}>
          <LogLoader done={loader.done} label={"Loading Access Logs…"} />
        </div>
      ) : notAvailable ? (
        <GetStartedTest
          icon={
            <SquareIcon
              icon={
                <ReverseProxyIcon className={"text-nb-gray-200"} size={20} />
              }
              color={"gray"}
              size={"large"}
            />
          }
          title={"Access Logs Not Available"}
          description={
            "This NetBird account doesn't expose reverse-proxy access logs (Cloud ingress feature)."
          }
        />
      ) : view === "summary" ? (
        <ProxyLogsSummary
          rows={summaryRows}
          isLoading={summaryQ.isPending}
          hasFilters={hasFilters}
          perPage={perPage}
          onPerPage={onPerPage}
          search={search}
          onSearch={onSearch}
          filters={filters}
          columnFilters={columnFilters}
          onColumnFiltersChange={onColumnFiltersChange}
          menuFilters={menu}
          chipFilters={chips}
          columnContext={columnContext}
          onDrill={onDrill}
          onViewRaw={setRaw}
          onRefresh={() => {
            onRefresh().then();
          }}
          onResetFilters={onResetFilters}
          toolbarStart={toolbarStart}
        />
      ) : (
        <ReverseProxyEventsTable
          logs={logs}
          isLoading={logsQ.isPending}
          hasFilters={hasFilters}
          perPage={perPage}
          onPerPage={onPerPage}
          search={search}
          onSearch={onSearch}
          columnFilters={columnFilters}
          onColumnFiltersChange={onColumnFiltersChange}
          menuFilters={menu}
          chipFilters={chips}
          columnContext={columnContext}
          onViewRaw={setRaw}
          onRefresh={() => {
            onRefresh().then();
          }}
          onResetFilters={onResetFilters}
          toolbarStart={toolbarStart}
          pager={
            logs.length > 0 && (
              <div className={"p-default pb-8"} data-testid={"logs-pager"}>
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  onPage={setPage}
                  total={logsQ.data?.total ?? 0}
                  totalCapped={logsQ.data?.totalCapped}
                  label={"requests"}
                />
              </div>
            )
          }
        />
      )}

      {raw && (
        <RawModal
          data={raw}
          title={"Raw Access Log"}
          onClose={() => setRaw(null)}
        />
      )}
    </PageContainer>
  );
}
