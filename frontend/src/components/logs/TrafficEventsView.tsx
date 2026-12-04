import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { type ColumnFiltersState, functionalUpdate, type SortingState, type Updater } from '@tanstack/react-table';
import type { DateRange } from 'react-day-picker';
import type { UserOption } from '@nb/components/table/filters/UsersPicker';
import TrafficEventsTable from '@nb/cloud/traffic-events/TrafficEventsTable';
import { DateRangePicker, isDefaultLogRange } from '@/components/logs/DateRangePicker';
import { RawModal } from '@/components/logs/RawModal';
import { summaryTableRows, TrafficSummaryTable } from '@/components/logs/TrafficSummaryTable';
import {
  TrafficEmptyCard,
  TrafficTypeToggle,
  TrafficViewToggle,
  useTrafficFilterDefs,
  useTrafficView,
} from '@/components/logs/TrafficToolbar';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { LogLoader, useSettledDelay } from '@/components/common/LogLoader';
import { Pagination } from '@/components/common/Pagination';
import { formatUserId } from '@/lib/logfmt';
import { useNetbirdRefresh } from '@/lib/mutations';
import { type LogParams, useLogs, useLogSummary, useLogUsers } from '@/lib/queries';
import {
  applyTrafficColumnFilters,
  DETAILED_DEFAULT_SORT,
  DETAILED_SORT_KEYS,
  errorStatus,
  flowsFromEvents,
  hasTrafficFilters,
  NO_TRAFFIC_FILTERS,
  sortParams,
  SUMMARY_DEFAULT_SORT,
  SUMMARY_SORT_KEYS,
  trafficColumnFilters,
  type TrafficFilters,
  type TrafficPair,
  trafficParams,
} from '@/lib/trafficEvents';
import type { LogEvent } from '@/lib/types';
import { useSearchText } from '@/lib/useSearchText';

export const TRAFFIC_SEARCH_PLACEHOLDER = 'Search by ip, port, peer or resource...';

type Props = {
  fixed?: Pick<LogParams, 'source' | 'destination'>;
  defaultRange: () => DateRange;
  initialRange?: () => DateRange;
  rangeIsFilter: boolean;
  showTypeAndFilters: boolean;
  showRouter: boolean;
  seesAll: boolean;
  toolbarExtra?: ReactNode;
};

function rangeParams(range: DateRange | undefined) {
  return {
    from: range?.from ? range.from.toISOString() : undefined,
    to: range?.to ? range.to.toISOString() : undefined,
  };
}

export function TrafficEventsView({ fixed, defaultRange, initialRange, rangeIsFilter, showTypeAndFilters, showRouter, seesAll, toolbarExtra }: Props) {
  const [filters, setFilters] = useState<TrafficFilters>(NO_TRAFFIC_FILTERS);
  const [range, setRange] = useState<DateRange | undefined>(initialRange ?? defaultRange);
  const [perPage, setPerPage] = useState(25);
  const [detailedPage, setDetailedPage] = useState(1);
  const [summaryPage, setSummaryPage] = useState(1);
  const [detailedSort, setDetailedSort] = useState<SortingState>(DETAILED_DEFAULT_SORT);
  const [summarySort, setSummarySort] = useState<SortingState>(SUMMARY_DEFAULT_SORT);
  const [raw, setRaw] = useState<LogEvent | null>(null);

  const fixedKey = JSON.stringify(fixed ?? {});
  const [seenFixedKey, setSeenFixedKey] = useState(fixedKey);
  if (seenFixedKey !== fixedKey) {
    setSeenFixedKey(fixedKey);
    setFilters((f) => ({ ...f, pair: null }));
    setDetailedPage(1);
    setSummaryPage(1);
  }

  const base = useMemo<LogParams>(
    () => ({ ...trafficParams(filters, rangeParams(range)), ...JSON.parse(fixedKey) }),
    [filters, range, fixedKey],
  );
  const detailedParams = useMemo<LogParams>(
    () => ({ ...base, page: detailedPage, per_page: perPage, ...sortParams(detailedSort, DETAILED_SORT_KEYS) }),
    [base, detailedPage, perPage, detailedSort],
  );
  const summaryParams = useMemo<LogParams>(
    () => ({ ...base, page: summaryPage, per_page: perPage, ...sortParams(summarySort, SUMMARY_SORT_KEYS) }),
    [base, summaryPage, perPage, summarySort],
  );

  const [view, changeView] = useTrafficView(detailedParams);
  const logsQ = useLogs(detailedParams, view === 'detailed');
  const summaryQ = useLogSummary(summaryParams, view === 'summary');
  const refresh = useNetbirdRefresh();

  const firstPage = useCallback(() => {
    setDetailedPage(1);
    setSummaryPage(1);
  }, []);
  const updateFilters = useCallback((change: (f: TrafficFilters) => TrafficFilters) => {
    setFilters(change);
    firstPage();
  }, [firstPage]);

  const searchText = useSearchText((value) => updateFilters((f) => ({ ...f, search: value })));

  const usersQ = useLogUsers(seesAll && showTypeAndFilters);
  const users = useMemo<UserOption[]>(
    () => (usersQ.data || []).map((u) => ({ id: u.user_id, name: u.display_name || formatUserId(u.user_id), email: u.email || '' })),
    [usersQ.data],
  );
  const { menu, chips } = useTrafficFilterDefs(users, seesAll, showTypeAndFilters);
  const columnFilters = useMemo(() => trafficColumnFilters(filters), [filters]);
  const onColumnFiltersChange = useCallback((next: Updater<ColumnFiltersState>) => {
    updateFilters((f) => applyTrafficColumnFilters(f, functionalUpdate(next, trafficColumnFilters(f))));
  }, [updateFilters]);

  const flows = useMemo(() => flowsFromEvents(logsQ.data?.events || [], logsQ.data?.users || {}), [logsQ.data]);
  const summaryRows = useMemo(() => summaryTableRows(summaryQ.data?.rows || [], summaryQ.data?.users || {}), [summaryQ.data]);

  const rangeChanged = rangeIsFilter && !isDefaultLogRange(range);
  const hasFilters = hasTrafficFilters(filters) || rangeChanged;

  const onResetFilters = () => {
    searchText.clear();
    setFilters(NO_TRAFFIC_FILTERS);
    setRange(defaultRange());
    firstPage();
  };
  const onDrill = (pair: TrafficPair) => {
    updateFilters((f) => ({ ...f, pair }));
    changeView('detailed');
    window.scrollTo({ top: 0 });
  };
  const onRefresh = () => {
    refresh.mutateAsync().catch(() => undefined);
  };
  const onPerPage = useCallback((n: number) => {
    setPerPage(n);
    firstPage();
  }, [firstPage]);
  const onDetailedSort = useCallback((next: Updater<SortingState>) => {
    setDetailedSort((s) => functionalUpdate(next, s));
    setDetailedPage(1);
  }, []);
  const onSummarySort = useCallback((next: Updater<SortingState>) => {
    setSummarySort((s) => functionalUpdate(next, s));
    setSummaryPage(1);
  }, []);

  const activeQ = view === 'detailed' ? logsQ : summaryQ;
  const loader = useSettledDelay(activeQ.isLoading);
  const refused = errorStatus(activeQ.error) === 403;
  const shownCount = refused ? 0 : view === 'detailed' ? flows.length : summaryRows.length;
  const errorBox = activeQ.isError ? (
    <LoadErrorCallout error={activeQ.error} onRetry={() => { activeQ.refetch(); }} retrying={activeQ.isFetching} testId="traffic" />
  ) : null;
  const emptyCard = view === 'detailed'
    ? <TrafficEmptyCard title="No Events Found" description="Try adjusting your filters or date range." />
    : <TrafficEmptyCard title="No Traffic Found" description="Try adjusting your filters or date range." />;

  let body: { getStartedCard: ReactNode; aboveRows: ReactNode; tableHasFilters: boolean } = {
    getStartedCard: emptyCard, aboveRows: null, tableHasFilters: hasFilters,
  };
  if (loader.visible) {
    body = {
      getStartedCard: (
        <div className="nb-legacy p-default">
          <LogLoader done={loader.done} label={view === 'detailed' ? 'Loading Events…' : 'Summarizing Traffic…'} />
        </div>
      ),
      aboveRows: null,
      tableHasFilters: false,
    };
  } else if (errorBox && !shownCount) {
    body = { getStartedCard: errorBox, aboveRows: null, tableHasFilters: false };
  } else if (errorBox) {
    body = { ...body, aboveRows: errorBox };
  }
  const showRows = !loader.visible && shownCount > 0;

  const toolbarStart = (
    <>
      <TrafficViewToggle view={view} onChange={changeView} />
      {showTypeAndFilters && (
        <TrafficTypeToggle type={filters.type} onChange={(type) => updateFilters((f) => ({ ...f, type }))} />
      )}
      {toolbarExtra}
      <div className="nb-legacy">
        <DateRangePicker value={range} onChange={(r) => { setRange(r); firstPage(); }} />
      </div>
    </>
  );

  const shared = {
    isLoading: false,
    hasFilters: body.tableHasFilters,
    perPage,
    onPerPage,
    search: searchText.text,
    onSearch: searchText.setText,
    searchPlaceholder: TRAFFIC_SEARCH_PLACEHOLDER,
    columnFilters,
    onColumnFiltersChange,
    menuFilters: showTypeAndFilters ? menu : undefined,
    chipFilters: chips,
    onViewRaw: setRaw,
    onRefresh,
    isRefreshing: refresh.isPending || activeQ.isFetching,
    onResetFilters,
    resetActive: hasFilters || !!searchText.text,
    toolbarStart,
    aboveRows: body.aboveRows,
    getStartedCard: body.getStartedCard,
  };

  return (
    <>
      {view === 'summary' ? (
        <TrafficSummaryTable
          {...shared}
          rows={showRows ? summaryRows : []}
          base={base}
          sorting={summarySort}
          onSortingChange={onSummarySort}
          onDrill={onDrill}
          pager={showRows && (
            <div className="p-default pb-8" data-testid="traffic-pager">
              <Pagination
                page={summaryPage}
                totalPages={Math.max(summaryQ.data?.total_pages || 1, 1)}
                onPage={setSummaryPage}
                total={summaryQ.data?.total}
                totalCapped={summaryQ.data?.totalCapped}
                label="pairs"
              />
            </div>
          )}
        />
      ) : (
        <TrafficEventsTable
          {...shared}
          flows={showRows ? flows : []}
          showRouter={showRouter}
          sorting={detailedSort}
          onSortingChange={onDetailedSort}
          pager={showRows && (
            <div className="p-default pb-8" data-testid="traffic-pager">
              <Pagination
                page={detailedPage}
                totalPages={Math.max(Math.ceil((logsQ.data?.total || 0) / perPage), 1)}
                onPage={setDetailedPage}
                total={logsQ.data?.total}
                totalCapped={logsQ.data?.totalCapped}
                label="events"
              />
            </div>
          )}
        />
      )}
      <RawModal data={raw} onClose={() => setRaw(null)} />
    </>
  );
}
