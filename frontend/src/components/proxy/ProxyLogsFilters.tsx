import { useEffect, useMemo } from 'react';
import type { ColumnDef, Table } from '@tanstack/react-table';
import ButtonGroup from '@nb/components/ButtonGroup';
import { formatRadioChip, type RadioOption, RadioPicker } from '@nb/components/table/filters/RadioPicker';
import { TextInputPicker } from '@nb/components/table/filters/TextInputPicker';
import { formatUsersChip, type UserOption, UsersPicker } from '@nb/components/table/filters/UsersPicker';
import type { TableFilterDef } from '@nb/components/table/TableFilters';
import { LOG_FILTER, type LogServiceFilter } from '@/lib/proxyPages';

export type LogsView = 'summary' | 'detailed';

export function SyncPageSize<T>({ table, perPage, onPerPage }: { table: Table<T>; perPage: number; onPerPage: (n: number) => void }) {
  const size = table.getState().pagination.pageSize;
  useEffect(() => {
    if (size !== perPage) onPerPage(size);
  }, [size, perPage, onPerPage]);
  return null;
}

export function FirstPageOnChange<T>({ table, query }: { table: Table<T>; query: string }) {
  useEffect(() => {
    table.setPageIndex(0);
  }, [table, query]);
  return null;
}

const STATUS_OPTIONS: RadioOption<string | undefined>[] = [
  { value: undefined, label: 'All', dotClass: 'bg-nb-gray-500' },
  { value: 'success', label: 'Success', dotClass: 'bg-green-500' },
  { value: 'failed', label: 'Failed', dotClass: 'bg-red-500' },
];

const METHOD_OPTIONS: RadioOption<string | undefined>[] = [
  { value: undefined, label: 'All' },
  ...['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) => ({ value: m, label: m })),
];

function PairOnlyNote({ text }: { text: string }) {
  return <div className="max-w-[260px] px-3 py-2 text-xs text-nb-gray-400">{text}</div>;
}

export function useProxyLogFilterDefs(users: UserOption[]) {
  return useMemo(() => {
    const menu: TableFilterDef[] = [
      {
        id: LOG_FILTER.status,
        label: 'Status',
        renderPicker: (p) => <RadioPicker value={p.value as string | undefined} onChange={p.onChange} close={p.close} options={STATUS_OPTIONS} />,
        formatChip: (v) => formatRadioChip(v as string | undefined, STATUS_OPTIONS),
      },
      {
        id: LOG_FILTER.method,
        label: 'Method',
        renderPicker: (p) => <RadioPicker value={p.value as string | undefined} onChange={p.onChange} close={p.close} options={METHOD_OPTIONS} />,
        formatChip: (v) => formatRadioChip(v as string | undefined, METHOD_OPTIONS),
      },
      {
        id: LOG_FILTER.user,
        label: 'User',
        renderPicker: (p) => <UsersPicker value={p.value as string | undefined} onChange={p.onChange} close={p.close} options={users} valueKey="id" />,
        formatChip: (v) => formatUsersChip(v as string | undefined, users, 'id'),
      },
      {
        id: LOG_FILTER.location,
        label: 'Location / IP',
        renderPicker: (p) => <TextInputPicker value={p.value as string | undefined} onChange={p.onChange} close={p.close} placeholder="e.g. 10.0.0.5 or Berlin" />,
        formatChip: (v) => (typeof v === 'string' && v ? v : null),
      },
    ];
    const pairOnly: TableFilterDef[] = [
      {
        id: LOG_FILTER.service,
        label: 'Service',
        renderPicker: () => <PairOnlyNote text="Only requests to this service. Remove the filter to see every service." />,
        formatChip: (v) => (v ? (v as LogServiceFilter).name || 'Unknown Service' : null),
      },
      {
        id: LOG_FILTER.anonymous,
        label: 'User',
        renderPicker: () => <PairOnlyNote text="Only requests without a signed-in user. Remove the filter to see every user." />,
        formatChip: (v) => (v === true ? 'Anonymous' : null),
      },
    ];
    return { menu, chips: [...menu, ...pairOnly] };
  }, [users]);
}

export function hiddenFilterColumns<T>(ids: string[]): ColumnDef<T>[] {
  return ids.map((id) => ({ id, accessorFn: () => '', enableSorting: false, enableGlobalFilter: false }));
}

export const HIDDEN_PAIR_COLUMNS = { [LOG_FILTER.service]: false, [LOG_FILTER.anonymous]: false } as const;

export function LogsViewToggle({ view, onChange }: { view: LogsView; onChange: (v: LogsView) => void }) {
  return (
    <ButtonGroup>
      {(['summary', 'detailed'] as const).map((v) => (
        <ButtonGroup.Button
          key={v}
          variant={view === v ? 'tertiary' : 'secondary'}
          onClick={() => onChange(v)}
          data-testid={`logs-view-${v}`}
        >
          {v === 'summary' ? 'Summary' : 'Detailed'}
        </ButtonGroup.Button>
      ))}
    </ButtonGroup>
  );
}
