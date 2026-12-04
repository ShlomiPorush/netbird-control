import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { ChevronDown, ChevronUp, Eye, EyeOff, MonitorSmartphone, Package, Shield, Sparkles, Users } from 'lucide-react';
import { Callout } from '@nb/components/Callout';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { LoadErrorCallout } from '@/components/ui/LoadErrorCallout';
import {
  CATEGORIES, CATEGORY_META, CATEGORY_OPTIONS, STALE_OPTIONS, categoryCounts, compareDetail, findingMatches, ignoredFindings, isUnlisted,
  reportFindings, type Finding,
} from '@/lib/cleanupView';
import { formatTimestamp } from '@/lib/logfmt';
import { useSetCleanupIgnore } from '@/lib/mutations';
import { useCleanupScan } from '@/lib/queries';
import type { CleanupCategory } from '@/lib/types';

const TILE_ICONS: Record<CleanupCategory, typeof Shield> = {
  'orphaned-policy': Shield,
  'ineffective-policy': Shield,
  'empty-group': Users,
  'unreachable-resource': Package,
  'stale-peer': MonitorSmartphone,
};

const IGNORE_TITLE = 'Ignore - this is known and deliberate; it will stop appearing here and in the weekly digest';
const UNIGNORE_TITLE = 'Stop ignoring - the finding returns to the list and the weekly digest';

const searchFindings: FilterFn<Finding> = (row, _id, value) => findingMatches(row.original, String(value ?? ''));

function setCategory(table: Table<Finding>, category: string) {
  table.setPageIndex(0);
  table.getColumn('category')?.setFilterValue(category || undefined);
}

function currentCategory(table: Table<Finding>): string {
  return (table.getColumn('category')?.getFilterValue() as string | undefined) || '';
}

function NameCell({ f }: { f: Finding }) {
  return f.link
    ? <Link to={f.link} className="text-sm font-medium text-nb-gray-100 hover:text-netbird break-all" onClick={(e) => e.stopPropagation()}>{f.name}</Link>
    : <span className="text-sm font-medium text-nb-gray-100 break-all">{f.name}</span>;
}

function FindingActions({ f, busy, onIgnore }: { f: Finding; busy: boolean; onIgnore: (f: Finding) => void }) {
  return (
    <div className="flex items-center justify-end gap-3 whitespace-nowrap pr-4">
      {f.link && <Link to={f.link} className="text-sm text-netbird hover:underline">Open</Link>}
      <button
        type="button"
        onClick={() => onIgnore(f)}
        disabled={busy}
        title={IGNORE_TITLE}
        aria-label={`Ignore ${f.name}`}
        className="-m-2 p-2 text-nb-gray-400 hover:text-nb-gray-200 transition-colors disabled:opacity-50"
        data-testid="cleanup-ignore"
      >
        <EyeOff size={15} />
      </button>
    </div>
  );
}

function findingColumns(busy: boolean, onIgnore: (f: Finding) => void): ColumnDef<Finding>[] {
  return [
    {
      id: 'category',
      accessorFn: (f) => f.category,
      filterFn: 'equals',
      enableSorting: false,
      header: '',
      cell: () => null,
    },
    {
      id: 'type',
      accessorFn: (f) => CATEGORY_META[f.category].label,
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Type</DataTableHeader>,
      cell: ({ row }) => <SmallBadge variant={CATEGORY_META[row.original.category].variant}>{CATEGORY_META[row.original.category].label}</SmallBadge>,
    },
    {
      id: 'name',
      accessorFn: (f) => f.name.toLowerCase(),
      sortingFn: 'alphanumeric',
      header: ({ column }) => <DataTableHeader column={column}>Name</DataTableHeader>,
      cell: ({ row }) => <NameCell f={row.original} />,
    },
    {
      id: 'detail',
      accessorFn: (f) => f.detail,
      sortingFn: (a, b) => compareDetail(a.original, b.original),
      header: ({ column }) => <DataTableHeader column={column}>Details</DataTableHeader>,
      cell: ({ row }) => <span className="text-sm text-nb-gray-300">{row.original.detail}</span>,
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => <FindingActions f={row.original} busy={busy} onIgnore={onIgnore} />,
    },
  ];
}

function FindingCards({ table, busy, onIgnore }: { table: Table<Finding>; busy: boolean; onIgnore: (f: Finding) => void }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: f }) => (
        <div key={f.key} className="min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3" data-testid="cleanup-card">
          <div className="flex items-center justify-between gap-2">
            <SmallBadge variant={CATEGORY_META[f.category].variant}>{CATEGORY_META[f.category].label}</SmallBadge>
            <div className="-mr-4"><FindingActions f={f} busy={busy} onIgnore={onIgnore} /></div>
          </div>
          <div className="mt-2"><NameCell f={f} /></div>
          <div className="mt-1 text-xs text-nb-gray-400">{f.detail}</div>
        </div>
      ))}
    </div>
  );
}

function CategoryTiles({ table, counts, proxyUnread }: { table: Table<Finding>; counts: Record<string, number>; proxyUnread: boolean }) {
  const active = currentCategory(table);
  return (
    <div className="p-default pb-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3" data-testid="cleanup-tiles">
      {CATEGORIES.map((cat) => {
        const meta = CATEGORY_META[cat];
        const Icon = TILE_ICONS[cat];
        const n = counts[cat] || 0;
        const on = active === cat;
        return (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(table, on ? '' : cat)}
            title={meta.explain}
            aria-pressed={on}
            className={cn(
              'rounded-lg border p-3 text-left transition-colors min-w-0',
              on ? 'border-netbird/60 bg-netbird/5' : 'border-nb-gray-900 bg-nb-gray-940/40 hover:border-nb-gray-800',
            )}
          >
            <div className="flex items-center gap-2 text-xs text-nb-gray-400"><Icon size={14} className="shrink-0" /><span className="truncate">{meta.plural}</span></div>
            <div className={cn('mt-1 text-xl font-medium tabular-nums', n ? 'text-nb-gray-100' : 'text-nb-gray-500')}>{isUnlisted(cat, proxyUnread) ? '-' : n}</div>
          </button>
        );
      })}
    </div>
  );
}

function IgnoredList({ findings, busy, onUnignore }: { findings: Finding[]; busy: boolean; onUnignore: (f: Finding) => void }) {
  const [open, setOpen] = useState(false);
  if (!findings.length) return null;
  return (
    <div className="p-default py-8" data-testid="cleanup-ignored">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 text-sm text-nb-gray-400 hover:text-nb-gray-200 transition-colors"
      >
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {findings.length} Ignored Finding{findings.length === 1 ? '' : 's'}
      </button>
      {open && (
        <div className="mt-3 flex flex-col gap-2">
          {findings.map((f) => (
            <div key={`ign:${f.key}`} className="flex flex-wrap items-center gap-3 rounded-md border border-nb-gray-900 bg-nb-gray-940/40 px-3.5 py-2.5">
              <SmallBadge variant="gray">{CATEGORY_META[f.category].label}</SmallBadge>
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-nb-gray-200 break-all">{f.name}</span>
                <span className="block text-xs text-nb-gray-400">{f.detail}</span>
              </span>
              <button
                type="button"
                onClick={() => onUnignore(f)}
                disabled={busy}
                title={UNIGNORE_TITLE}
                className="inline-flex items-center gap-1.5 text-sm text-nb-gray-400 hover:text-netbird transition-colors shrink-0 disabled:opacity-50"
              >
                <Eye size={14} /> Unignore
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CleanupView() {
  const [staleDays, setStaleDays] = useState(30);
  const [sorting, setSorting] = useState<SortingState>([{ id: 'type', desc: false }]);
  const { data, isPending, isFetching, error, refetch } = useCleanupScan(staleDays);
  const setIgnore = useSetCleanupIgnore();
  const findings = useMemo(() => (data ? reportFindings(data, formatTimestamp) : undefined), [data]);
  const ignored = useMemo(() => (data ? ignoredFindings(data, formatTimestamp) : []), [data]);
  const counts = useMemo(() => categoryCounts(findings || []), [findings]);
  const proxyUnread = !!data?.proxyUnread;
  const busy = setIgnore.isPending;

  const ignoreMutate = setIgnore.mutate;
  const toggleIgnore = (f: Finding, ignore: boolean) => ignoreMutate({ category: f.category, id: f.id, name: f.name, ignore });
  const columns = useMemo(
    () => findingColumns(busy, (f) => ignoreMutate({ category: f.category, id: f.id, name: f.name, ignore: true })),
    [busy, ignoreMutate],
  );

  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the cleanup scan" onRetry={() => void refetch()} retrying={isFetching} testId="cleanup" />
    : null;

  return (
    <>
      {proxyUnread && (
        <div className="p-default pb-6">
          <Callout variant="warning">Reverse Proxy services couldn't be read, so some groups and resources aren't listed.</Callout>
        </div>
      )}
      <DataTable
        uniqueKey="operations-cleanup"
        text="Cleanup"
        data={findings}
        columns={columns}
        columnVisibility={{ category: false }}
        isLoading={isPending && !error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        globalFilterFn={searchFindings}
        searchPlaceholder="Search findings..."
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        noResultsTitle="No Matching Findings"
        noResultsDescription="Try clearing the search or the category filter."
        aboveTable={(table) => (
          <>
            {findings?.length ? errorCallout : null}
            <CategoryTiles table={table} counts={counts} proxyUnread={proxyUnread} />
          </>
        )}
        rightSide={() => (
          <div className="ml-auto flex items-center gap-3">
            {data?.scannedAt && <span className="hidden sm:inline text-xs text-nb-gray-400" data-testid="cleanup-scanned">Scanned {formatTimestamp(data.scannedAt)}</span>}
          </div>
        )}
        mobileRows={(table) => <FindingCards table={table} busy={busy} onIgnore={(f) => toggleIgnore(f, true)} />}
        getStartedCard={errorCallout ?? (
          <GetStartedTest
            icon={<SquareIcon icon={<Sparkles size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
            title={proxyUnread ? 'No Other Findings' : 'All Clean'}
            description={proxyUnread
              ? 'No dangling policies or stale devices were found. Rescan to check groups and resources again.'
              : 'No dangling policies, unused groups, unreachable resources or stale devices were found.'}
          />
        )}
      >
        {(table) => (
          <>
            <div className="w-56">
              <SelectDropdown value={currentCategory(table)} onChange={(v) => setCategory(table, v)} options={CATEGORY_OPTIONS} />
            </div>
            <div className="w-52">
              <SelectDropdown
                value={String(staleDays)}
                onChange={(v) => { table.setPageIndex(0); setStaleDays(Number(v)); }}
                options={STALE_OPTIONS}
              />
            </div>
            <DataTableRowsPerPage table={table} disabled={!findings?.length} />
            <DataTableRefreshButton onClick={() => void refetch()} isRefreshing={isFetching} />
          </>
        )}
      </DataTable>
      <IgnoredList findings={ignored} busy={busy} onUnignore={(f) => toggleIgnore(f, false)} />
    </>
  );
}
