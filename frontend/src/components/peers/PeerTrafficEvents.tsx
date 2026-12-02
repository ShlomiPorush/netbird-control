import { useEffect, useState } from 'react';
import { RefreshCw, Rows3 } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { cn } from '@/lib/cn';
import { useLogs, type LogParams } from '@/lib/queries';
import { useNetbirdRefresh } from '@/lib/mutations';
import { useDebounced } from '@/lib/useDebounced';
import { useServerSort } from '@/lib/useTableSort';
import type { LogEvent, UserRef } from '@/lib/types';
import { EmptyState, LoadingState, Pagination, IconButton, SearchInput, ClearFiltersButton } from '@/components/ui';
import { Segmented, ToolbarMenu } from '@/components/logs/toolbar';
import { ROWS_PER_PAGE_OPTIONS } from '@/lib/useClientPagination';
import { DateRangePicker } from '@/components/logs/DateRangePicker';
import { EventsTable } from '@/components/logs/EventsTable';
import { TrafficSummary } from '@/components/logs/TrafficSummary';
import { RawModal } from '@/components/logs/RawModal';

type Direction = 'inbound' | 'outbound';

function last7Days(): DateRange {
  const now = new Date();
  const from = new Date(now); from.setDate(from.getDate() - 7); from.setHours(0, 0, 0, 0);
  const to = new Date(now); to.setHours(23, 59, 59, 999);
  return { from, to };
}

export function PeerTrafficEvents({ query }: { query: string }) {
  const [direction, setDirection] = useState<Direction>('outbound');
  const [search, setSearch] = useState('');
  const [range, setRange] = useState<DateRange | undefined>(last7Days);
  const [perPage, setPerPage] = useState(25);
  const [page, setPage] = useState(1);
  const [raw, setRaw] = useState<LogEvent | null>(null);
  const [view, setView] = useState<'summary' | 'detailed'>(() => (localStorage.getItem('nb_traffic_view') === 'detailed' ? 'detailed' : 'summary'));
  const switchView = (v: string) => { setView(v as 'summary' | 'detailed'); try { localStorage.setItem('nb_traffic_view', v); } catch { return; } };

  const dSearch = useDebounced(search);
  const { sort, dir, state: sortState, params: sortParams } = useServerSort();
  useEffect(() => { setPage(1); }, [query, direction, dSearch, range, perPage, sort, dir]);

  const params: LogParams = {
    page,
    per_page: perPage,
    search: dSearch || undefined,
    source: direction === 'outbound' ? query : undefined,
    destination: direction === 'inbound' ? query : undefined,
    from: range?.from ? range.from.toISOString() : undefined,
    to: range?.to ? range.to.toISOString() : undefined,
    ...sortParams,
  };
  const { data, isLoading, isFetching, refetch } = useLogs(params, view === 'detailed');
  const refresh = useNetbirdRefresh();
  const events = data?.events || [];
  const usersMap: Record<string, UserRef> = data?.users || {};
  const totalPages = Math.max(Math.ceil((data?.total || 0) / perPage), 1);

  if (!query) return <EmptyState title="No Traffic Events" hint="This peer has no address to match events against." />;

  return (
    <div>
      <p className="text-[0.95rem] text-nb-gray-500 dark:text-nb-gray-400 mb-5">
        Here you can see all the {direction} traffic events for this peer.
      </p>

      <div className="flex flex-wrap items-center gap-3 mb-5">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by ip, port, peer or resource…" />
        <Segmented
          options={[{ value: 'summary', label: 'Summary' }, { value: 'detailed', label: 'Detailed' }]}
          value={view}
          onChange={switchView}
        />
        <Segmented
          options={[{ value: 'inbound', label: 'Inbound' }, { value: 'outbound', label: 'Outbound' }]}
          value={direction}
          onChange={(v) => setDirection(v as Direction)}
        />
        <DateRangePicker value={range} onChange={setRange} />
        <ToolbarMenu icon={<Rows3 size={15} />} label={`${perPage} rows per page`} value={String(perPage)} onChange={(v) => setPerPage(Number(v))} options={ROWS_PER_PAGE_OPTIONS} align="end" width={185} />
        <ClearFiltersButton active={!!search} onClear={() => { setSearch(''); setRange(last7Days()); }} />
        <IconButton onClick={async () => { await refresh.mutateAsync(); refetch(); }} title="Refresh" className="h-[42px] w-[42px] ml-auto">
          <RefreshCw size={15} className={cn((refresh.isPending || isFetching) && 'animate-spin')} />
        </IconButton>
      </div>

      {view === 'summary' ? (
        <TrafficSummary perPage={perPage} sortState={sortState}
          onDrill={(r) => {
            setSearch(direction === 'outbound' ? (r.destinationName || r.destinationHost) : (r.sourceName || r.sourceHost));
            switchView('detailed');
          }}
          filters={{
          search: dSearch || undefined,
          source: direction === 'outbound' ? query : undefined,
          destination: direction === 'inbound' ? query : undefined,
          from: range?.from ? range.from.toISOString() : undefined,
          to: range?.to ? range.to.toISOString() : undefined,
          ...sortParams,
        }} />
      ) : (
        <>
          {isLoading ? <LoadingState /> : <EventsTable events={events} usersMap={usersMap} maxGroups={perPage} onRaw={setRaw} showRouter={false} minWidth={820} sortState={sortState} />}
          {!!events.length && <Pagination page={page} totalPages={totalPages} onPage={setPage} total={data?.total} totalCapped={data?.totalCapped} label="events" />}
        </>
      )}
      <RawModal data={raw} onClose={() => setRaw(null)} />
    </div>
  );
}
