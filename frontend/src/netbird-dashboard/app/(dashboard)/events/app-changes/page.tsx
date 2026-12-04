import { useCallback, useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { DateRange } from 'react-day-picker';
import ActivityIcon from '@nb/assets/icons/ActivityIcon';
import PageContainer from '@nb/layouts/PageContainer';
import { ActivityEntryRow } from '@nb/modules/activity/ActivityEntryRow';
import { Value } from '@nb/modules/activity/ActivityDescription';
import { getColorFromCode } from '@nb/modules/activity/utils';
import { AppChangeIcon } from '@/components/audit/AppChangeIcon';
import { AuditDataTable, AuditPager } from '@/components/audit/AuditDataTable';
import { AuditEmptyCard, AuditPageHeader, MetaRows, metaEntries, ToolbarSelect, useAuditBody } from '@/components/audit/AuditShared';
import { DateRangePicker } from '@/components/logs/DateRangePicker';
import { Pagination } from '@/components/common/Pagination';
import { actionLabel } from '@/lib/auditLabels';
import { APP_CATEGORIES, APP_CHANGES_SORTS, NEWEST_FIRST, rangeParams, sortChoiceParams } from '@/lib/auditPages';
import { formatTimestamp } from '@/lib/logfmt';
import { useNetbirdRefresh } from '@/lib/mutations';
import { type LogParams, useAuditLog, useNetworks } from '@/lib/queries';
import type { AuditEvent } from '@/lib/types';
import { useSearchText } from '@/lib/useSearchText';

type Row = { id: string; ev: AuditEvent };
type NetName = (action: string, target?: string) => string;

function AppChangeEntry({ ev, netName }: { ev: AuditEvent; netName: NetName }) {
  const actor = ev.actor_name || ev.actor_email || 'Unknown';
  const target = netName(ev.action, ev.target);
  return (
    <ActivityEntryRow
      testId="app-change"
      icon={<AppChangeIcon action={ev.action} />}
      color={getColorFromCode(ev.action)}
      user={{ id: ev.actor_id, name: actor, email: ev.actor_name && ev.actor_email ? ev.actor_email : undefined }}
      time={formatTimestamp(ev.timestamp)}
      description={
        <span className="inline-flex flex-wrap items-center gap-x-1.5 min-w-0">
          <span>{actionLabel(ev.action)}</span>
          {target && <Value className="max-h-none break-all">{target}</Value>}
        </span>
      }
      details={<MetaRows meta={metaEntries(ev.meta)} />}
    />
  );
}

export default function AppChangesPage() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [range, setRange] = useState<DateRange | undefined>(undefined);
  const [sort, setSort] = useState(NEWEST_FIRST);

  const params = useMemo<LogParams>(() => ({
    page,
    per_page: perPage,
    search: search || undefined,
    category: category || undefined,
    ...rangeParams(range),
    ...sortChoiceParams(sort),
  }), [page, perPage, search, category, range, sort]);
  const query = useAuditLog(params);
  const refresh = useNetbirdRefresh();

  const networks = useNetworks().data;
  const netName = useMemo<NetName>(() => {
    const names = new Map((networks || []).map((n) => [n.id, n.name || n.id]));
    return (action, target) => (target && action.startsWith('network.') && names.has(target) ? names.get(target)! : (target || ''));
  }, [networks]);

  const rows = useMemo<Row[]>(() => (query.data?.events || []).map((ev) => ({ id: String(ev.id), ev })), [query.data]);
  const columns = useMemo<ColumnDef<Row>[]>(() => [{
    id: 'entry',
    accessorFn: () => '',
    enableSorting: false,
    cell: ({ row }) => <AppChangeEntry ev={row.original.ev} netName={netName} />,
  }], [netName]);

  const hasFilters = !!search || !!range || !!category;
  const body = useAuditBody({
    query,
    rowCount: rows.length,
    hasFilters,
    loaderLabel: 'Loading Audit Log…',
    noun: 'changes',
    emptyCard: (
      <AuditEmptyCard
        icon={<ActivityIcon size={20} className="fill-nb-gray-200" />}
        title="No Changes Recorded Yet"
        description="Changes you make through the app (resources, settings, templates, filters) will appear here."
      />
    ),
  });

  const firstPage = () => setPage(1);
  const searchText = useSearchText((value) => { setSearch(value); setPage(1); });
  const onPerPage = useCallback((n: number) => { setPerPage(n); setPage(1); }, []);
  const onReset = () => { searchText.clear(); setSearch(''); setCategory(''); setRange(undefined); firstPage(); };

  return (
    <PageContainer>
      <AuditPageHeader title="App Changes">Changes made through this app.</AuditPageHeader>
      <AuditDataTable
        timeline={true}
        text="App Changes"
        rows={body.showRows ? rows : []}
        columns={columns}
        perPage={perPage}
        onPerPage={onPerPage}
        search={searchText.text}
        onSearch={searchText.setText}
        searchPlaceholder="Search by action, target or user…"
        hasFilters={body.tableHasFilters}
        resetActive={hasFilters || !!searchText.text}
        onReset={onReset}
        onRefresh={() => { refresh.mutateAsync().catch(() => undefined); }}
        isRefreshing={refresh.isPending || query.isFetching}
        toolbarStart={
          <>
            <ToolbarSelect testId="audit-category" value={category} onChange={(v) => { setCategory(v); firstPage(); }} options={APP_CATEGORIES} />
            <div className="nb-legacy">
              <DateRangePicker value={range} onChange={(r) => { setRange(r); firstPage(); }} />
            </div>
            <ToolbarSelect testId="audit-sort" width={170} value={sort} onChange={(v) => { setSort(v); firstPage(); }} options={APP_CHANGES_SORTS} />
          </>
        }
        aboveRows={body.aboveRows}
        getStartedCard={body.getStartedCard}
        pager={body.showRows && (
          <AuditPager>
            <Pagination
              page={page}
              totalPages={Math.max(Math.ceil((query.data?.total || 0) / perPage), 1)}
              onPage={setPage}
              total={query.data?.total}
              totalCapped={query.data?.totalCapped}
              label="changes"
            />
          </AuditPager>
        )}
      />
    </PageContainer>
  );
}
