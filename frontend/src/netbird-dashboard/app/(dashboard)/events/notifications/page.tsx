import { useCallback, useMemo, useState } from 'react';
import { type ColumnDef, functionalUpdate, type SortingState, type Updater } from '@tanstack/react-table';
import type { DateRange } from 'react-day-picker';
import { Eye, Mail } from 'lucide-react';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import PageContainer from '@nb/layouts/PageContainer';
import { AuditDataTable, AuditPager } from '@/components/audit/AuditDataTable';
import { AuditEmptyCard, AuditPageHeader, ToolbarSelect, useAuditBody } from '@/components/audit/AuditShared';
import { MessagePreviewModal } from '@/components/audit/MessagePreviewModal';
import { ChannelBadge, FeatureBadge, OutcomeBadge } from '@/components/audit/OutboundBadges';
import { DateRangePicker } from '@/components/logs/DateRangePicker';
import { Pagination } from '@/components/common/Pagination';
import { columnSortParams, OUTBOUND_CHANNELS, OUTBOUND_SORT_KEYS, OUTBOUND_STATUSES, rangeParams } from '@/lib/auditPages';
import { formatTimestamp } from '@/lib/logfmt';
import { useOutboundLog } from '@/lib/queries';
import type { OutboundEntry } from '@/lib/types';
import { useSearchText } from '@/lib/useSearchText';

type Row = { id: string; m: OutboundEntry };

function PreviewButton({ onClick, label = false }: { onClick: () => void; label?: boolean }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      title="Preview"
      aria-label="Preview"
      data-testid="outbound-preview"
      className={label
        ? 'ml-auto inline-flex items-center gap-1 text-[0.78rem] text-nb-gray-300 hover:text-netbird'
        : 'inline-flex h-8 w-8 items-center justify-center rounded-md text-nb-gray-400 hover:text-netbird hover:bg-nb-gray-900'}
    >
      <Eye size={label ? 13 : 15} />
      {label && 'Preview'}
    </button>
  );
}

function makeColumns(onPreview: (id: number) => void): ColumnDef<Row>[] {
  const sortable = (id: string, label: string, cell: ColumnDef<Row>['cell']): ColumnDef<Row> => ({
    id,
    accessorFn: () => '',
    header: ({ column }) => <DataTableHeader column={column}>{label}</DataTableHeader>,
    cell,
  });
  return [
    sortable('time', 'Time', ({ row }) => <span className="text-[0.82rem] text-nb-gray-400 whitespace-nowrap">{formatTimestamp(row.original.m.timestamp)}</span>),
    sortable('channel', 'Channel', ({ row }) => <ChannelBadge channel={row.original.m.channel} />),
    sortable('recipient', 'Recipient', ({ row }) => <span className="text-sm text-nb-gray-200 break-all">{row.original.m.recipient || '-'}</span>),
    sortable('feature', 'Feature', ({ row }) => <FeatureBadge feature={row.original.m.feature} />),
    sortable('subject', 'Message', ({ row }) => (
      <span className="text-sm text-nb-gray-300 line-clamp-2 max-w-md" title={row.original.m.subject}>{row.original.m.subject || '-'}</span>
    )),
    {
      id: 'status',
      accessorFn: () => '',
      enableSorting: false,
      header: ({ column }) => <DataTableHeader column={column} sorting={false}>Status</DataTableHeader>,
      cell: ({ row }) => <OutcomeBadge row={row.original.m} />,
    },
    {
      id: 'preview',
      accessorFn: () => '',
      enableSorting: false,
      header: () => null,
      cell: ({ row }) => <div className="text-right"><PreviewButton onClick={() => onPreview(row.original.m.id)} /></div>,
    },
  ];
}

function NotificationCards({ rows, onPreview }: { rows: Row[]; onPreview: (id: number) => void }) {
  return (
    <div className="flex flex-col gap-2.5 p-default" data-testid="outbound-cards">
      {rows.map(({ id, m }) => (
        <div key={id} className="rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3">
          <div className="flex items-center justify-between gap-2">
            <ChannelBadge channel={m.channel} />
            <span className="text-[0.72rem] text-nb-gray-400 whitespace-nowrap shrink-0">{formatTimestamp(m.timestamp)}</span>
          </div>
          <div className="mt-2.5 text-sm break-all text-nb-gray-200">{m.recipient || '-'}</div>
          {m.subject && <div className="mt-1.5 text-[0.8rem] text-nb-gray-300">{m.subject}</div>}
          <div className="mt-2.5 flex items-center gap-2 flex-wrap">
            {m.feature && <FeatureBadge feature={m.feature} />}
            <OutcomeBadge row={m} />
            <PreviewButton label={true} onClick={() => onPreview(m.id)} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function NotificationsPage() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState('');
  const [range, setRange] = useState<DateRange | undefined>(undefined);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [previewId, setPreviewId] = useState<number | null>(null);

  const query = useOutboundLog({
    page,
    per_page: perPage,
    search: search || undefined,
    channel: channel || undefined,
    status: status || undefined,
    ...rangeParams(range),
    ...columnSortParams(sorting, OUTBOUND_SORT_KEYS),
  });

  const rows = useMemo<Row[]>(() => (query.data?.rows || []).map((m) => ({ id: String(m.id), m })), [query.data]);
  const columns = useMemo(() => makeColumns(setPreviewId), []);

  const hasFilters = !!search || !!range || !!channel || !!status;
  const body = useAuditBody({
    query,
    rowCount: rows.length,
    hasFilters,
    loaderLabel: 'Loading Messages…',
    noun: 'messages',
    emptyCard: (
      <AuditEmptyCard
        icon={<Mail size={20} className="text-nb-gray-200" />}
        title="Nothing Sent Yet"
        description="Every email and Telegram message this app sends will be recorded here - who got it, when, and which feature sent it."
      />
    ),
  });

  const firstPage = () => setPage(1);
  const searchText = useSearchText((value) => { setSearch(value); setPage(1); });
  const onPerPage = useCallback((n: number) => { setPerPage(n); setPage(1); }, []);
  const onSortingChange = useCallback((next: Updater<SortingState>) => {
    setSorting((s) => functionalUpdate(next, s));
    setPage(1);
  }, []);
  const onReset = () => { searchText.clear(); setSearch(''); setChannel(''); setStatus(''); setRange(undefined); firstPage(); };
  const shown = body.showRows ? rows : [];

  return (
    <PageContainer>
      <AuditPageHeader title="Notifications">
        Every email and Telegram message this app sends - who got it, when, and which feature sent it.
      </AuditPageHeader>
      <AuditDataTable
        text="Notifications"
        rows={shown}
        columns={columns}
        perPage={perPage}
        onPerPage={onPerPage}
        search={searchText.text}
        onSearch={searchText.setText}
        searchPlaceholder="Search by recipient, message or feature…"
        sorting={sorting}
        onSortingChange={onSortingChange}
        hasFilters={body.tableHasFilters}
        resetActive={hasFilters || !!searchText.text}
        onReset={onReset}
        onRefresh={() => { query.refetch(); }}
        isRefreshing={query.isFetching}
        toolbarStart={
          <>
            <div className="nb-legacy">
              <DateRangePicker value={range} onChange={(r) => { setRange(r); firstPage(); }} />
            </div>
            <ToolbarSelect testId="outbound-channel" width={170} value={channel} onChange={(v) => { setChannel(v); firstPage(); }} options={OUTBOUND_CHANNELS} />
            <ToolbarSelect testId="outbound-status" width={170} value={status} onChange={(v) => { setStatus(v); firstPage(); }} options={OUTBOUND_STATUSES} />
          </>
        }
        aboveRows={body.aboveRows}
        getStartedCard={body.getStartedCard}
        mobileRows={() => <NotificationCards rows={shown} onPreview={setPreviewId} />}
        pager={body.showRows && (
          <AuditPager>
            <Pagination
              page={page}
              totalPages={Math.max(Math.ceil((query.data?.total || 0) / perPage), 1)}
              onPage={setPage}
              total={query.data?.total}
              totalCapped={query.data?.totalCapped}
              label="messages"
            />
          </AuditPager>
        )}
      />
      <MessagePreviewModal id={previewId} onClose={() => setPreviewId(null)} />
    </PageContainer>
  );
}
