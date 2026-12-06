import { useCallback, useMemo, useState } from 'react';
import { type ColumnDef, type ColumnFiltersState, functionalUpdate, type SortingState, type Updater } from '@tanstack/react-table';
import { MapPin, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import RoundedFlag from '@nb/assets/countries/RoundedFlag';
import NetworkRoutesIcon from '@nb/assets/icons/NetworkRoutesIcon';
import Badge from '@nb/components/Badge';
import CopyToClipboardText from '@nb/components/CopyToClipboardText';
import { Input } from '@nb/components/Input';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import { formatUsersChip, type UserOption, UsersPicker } from '@nb/components/table/filters/UsersPicker';
import type { TableFilterDef } from '@nb/components/table/TableFilters';
import PageContainer from '@nb/layouts/PageContainer';
import { AuditDataTable, AuditPager } from '@/components/audit/AuditDataTable';
import { AuditEmptyCard, AuditPageHeader, useAuditBody } from '@/components/audit/AuditShared';
import { IpDeviceCell } from '@/components/audit/IpDeviceCell';
import { hiddenFilterColumns } from '@/components/proxy/ProxyLogsFilters';
import { Pagination } from '@/components/common/Pagination';
import { columnSortParams, IP_HISTORY_SORT_KEYS } from '@/lib/auditPages';
import { formatTimestamp, formatUserId } from '@/lib/logfmt';
import { useIpHistory, useIpHistoryUsers } from '@/lib/queries';
import type { IpAssignment } from '@/lib/types';
import { useSearchText } from '@/lib/useSearchText';

const USER_FILTER = 'userId';

function IpValue({ value, countryCode }: { value: string; countryCode?: string }) {
  return (
    <span className="inline-flex items-center gap-2 min-w-0">
      {countryCode && <RoundedFlag country={countryCode} size={12} />}
      <CopyToClipboardText iconAlignment="right" message="IP has been copied to your clipboard">
        <span className="font-mono text-[0.82rem] text-nb-gray-100">{value}</span>
      </CopyToClipboardText>
    </span>
  );
}

function UserValue({ row }: { row: IpAssignment }) {
  return (
    <div className="min-w-0">
      <div className="text-sm text-nb-gray-200 truncate">{row.userName || (row.userId ? formatUserId(row.userId) : 'Server (no user)')}</div>
      {row.userEmail && <div className="text-[0.72rem] text-nb-gray-400 truncate">{row.userEmail}</div>}
    </div>
  );
}

function StatusBadge({ row }: { row: IpAssignment }) {
  return row.releasedAt
    ? <Badge variant="gray" size="xs" className="inline-flex">Released</Badge>
    : <Badge variant="green" size="xs" className="inline-flex">Active</Badge>;
}

function TimeText({ value }: { value: string | null }) {
  return <span className="text-[0.82rem] text-nb-gray-400 whitespace-nowrap">{formatTimestamp(value || '')}</span>;
}

const header = (label: string) => function SortHeader({ column }: { column: Parameters<typeof DataTableHeader>[0]['column'] }) {
  return <DataTableHeader column={column}>{label}</DataTableHeader>;
};

type Row = { id: string; a: IpAssignment };

const COLUMNS: ColumnDef<Row>[] = [
  { id: 'ip', accessorFn: (r) => r.a.ip, header: header('NetBird IP'), cell: ({ row }) => <IpValue value={row.original.a.ip} /> },
  {
    id: 'external',
    accessorFn: (r) => r.a.connectionIp,
    header: header('External IP'),
    cell: ({ row }) => (row.original.a.connectionIp
      ? <IpValue value={row.original.a.connectionIp} countryCode={row.original.a.countryCode} />
      : <span className="text-nb-gray-500 text-sm">-</span>),
  },
  { id: 'user', accessorFn: (r) => r.a.userName, header: header('User'), cell: ({ row }) => <UserValue row={row.original.a} /> },
  { id: 'device', accessorFn: (r) => r.a.peerName, header: header('Device'), cell: ({ row }) => <IpDeviceCell row={row.original.a} /> },
  { id: 'firstSeen', accessorFn: (r) => r.a.firstSeen, header: header('First Seen'), cell: ({ row }) => <TimeText value={row.original.a.firstSeen} /> },
  { id: 'lastSeen', accessorFn: (r) => r.a.releasedAt || r.a.lastSeen, header: header('Last Seen'), cell: ({ row }) => <TimeText value={row.original.a.releasedAt || row.original.a.lastSeen} /> },
  { id: 'status', accessorFn: (r) => (r.a.releasedAt ? 'released' : 'active'), header: header('Status'), cell: ({ row }) => <StatusBadge row={row.original.a} /> },
  ...hiddenFilterColumns<Row>([USER_FILTER]),
];

function IpHistoryCards({ rows }: { rows: Row[] }) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-2.5 p-default" data-testid="ip-cards">
      {rows.map(({ id, a: r }) => (
        <div key={id} className="rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex flex-col gap-1">
              <IpValue value={r.ip} />
              {r.connectionIp && <IpValue value={r.connectionIp} countryCode={r.countryCode} />}
            </div>
            <span className="shrink-0"><StatusBadge row={r} /></span>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <UserValue row={r} />
            <button
              type="button"
              onClick={() => navigate(`/peers/${encodeURIComponent(r.peerId)}`)}
              className="text-sm text-nb-gray-200 hover:text-netbird hover:underline truncate max-w-[150px] text-right"
            >
              {r.peerName || r.peerId}
            </button>
          </div>
          <div className="mt-2 text-[0.76rem] text-nb-gray-400">
            {formatTimestamp(r.firstSeen)} → {formatTimestamp(r.releasedAt || r.lastSeen)}
          </div>
        </div>
      ))}
    </div>
  );
}

function AtFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative w-[240px] max-w-full">
      <Input
        type="datetime-local"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        title="Only assignments active at this moment"
        icon={<MapPin size={14} />}
        className={value ? 'pr-8' : undefined}
        data-testid="ip-at"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          title="Clear time filter"
          aria-label="Clear time filter"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-nb-gray-400 hover:text-red-500"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

export default function IpHistoryPage() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [at, setAt] = useState('');
  const [user, setUser] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);

  const atIso = useMemo(() => {
    if (!at) return undefined;
    const d = new Date(at);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }, [at]);
  const query = useIpHistory({
    page,
    per_page: perPage,
    q: search || undefined,
    at: atIso,
    user: user || undefined,
    ...columnSortParams(sorting, IP_HISTORY_SORT_KEYS),
  });

  const logUsers = useIpHistoryUsers().data;
  const users = useMemo<UserOption[]>(
    () => (logUsers || []).map((u) => ({ id: u.user_id, name: u.display_name || formatUserId(u.user_id), email: u.email || '' })),
    [logUsers],
  );
  const filters = useMemo<TableFilterDef[]>(() => [{
    id: USER_FILTER,
    label: 'User',
    renderPicker: (p) => <UsersPicker value={p.value as string | undefined} onChange={p.onChange} close={p.close} options={users} valueKey="id" />,
    formatChip: (v) => formatUsersChip(v as string | undefined, users, 'id'),
  }], [users]);
  const columnFilters = useMemo<ColumnFiltersState>(() => (user ? [{ id: USER_FILTER, value: user }] : []), [user]);
  const onColumnFiltersChange = useCallback((next: Updater<ColumnFiltersState>) => {
    const value = functionalUpdate(next, columnFilters).find((f) => f.id === USER_FILTER)?.value;
    setUser(typeof value === 'string' ? value : '');
    setPage(1);
  }, [columnFilters]);

  const rows = useMemo<Row[]>(() => (query.data?.rows || []).map((a) => ({ id: String(a.id), a })), [query.data]);

  const hasFilters = !!search || !!at || !!user;
  const body = useAuditBody({
    query,
    rowCount: rows.length,
    hasFilters,
    loaderLabel: 'Loading IP History…',
    noun: 'assignments',
    emptyCard: (
      <AuditEmptyCard
        icon={<NetworkRoutesIcon size={20} className="fill-nb-gray-200" />}
        title="No IP Assignments Found"
        description="History builds up as peers are seen; try a different search or time."
      />
    ),
  });

  const searchText = useSearchText((value) => { setSearch(value); setPage(1); });
  const onPerPage = useCallback((n: number) => { setPerPage(n); setPage(1); }, []);
  const onSortingChange = useCallback((next: Updater<SortingState>) => {
    setSorting((s) => functionalUpdate(next, s));
    setPage(1);
  }, []);
  const onReset = () => { searchText.clear(); setSearch(''); setAt(''); setUser(''); setPage(1); };
  const shown = body.showRows ? rows : [];

  return (
    <PageContainer>
      <AuditPageHeader title="IP History">
        Every interval a NetBird IP was assigned to a device (and its owner). Search an IP and pick a
        point in time to answer “who held this IP then?” - useful when another system only logged the IP.
      </AuditPageHeader>
      <AuditDataTable
        text="IP History"
        rows={shown}
        columns={COLUMNS}
        columnVisibility={{ [USER_FILTER]: false }}
        perPage={perPage}
        onPerPage={onPerPage}
        search={searchText.text}
        onSearch={searchText.setText}
        searchPlaceholder="Search by IP, user or device…"
        sorting={sorting}
        onSortingChange={onSortingChange}
        columnFilters={columnFilters}
        onColumnFiltersChange={onColumnFiltersChange}
        filters={filters}
        hasFilters={body.tableHasFilters}
        resetActive={hasFilters || !!searchText.text}
        onReset={onReset}
        onRefresh={() => { query.refetch(); }}
        isRefreshing={query.isFetching}
        toolbarStart={<AtFilter value={at} onChange={(v) => { setAt(v); setPage(1); }} />}
        aboveRows={body.aboveRows}
        getStartedCard={body.getStartedCard}
        mobileRows={() => <IpHistoryCards rows={shown} />}
        pager={body.showRows && (
          <AuditPager>
            <Pagination
              page={page}
              totalPages={Math.max(query.data?.total_pages || 1, 1)}
              onPage={setPage}
              total={query.data?.total}
              label="assignments"
            />
          </AuditPager>
        )}
      />
    </PageContainer>
  );
}
