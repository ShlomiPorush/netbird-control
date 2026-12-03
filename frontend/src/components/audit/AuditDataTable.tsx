import type { ReactNode } from 'react';
import type { ColumnDef, ColumnFiltersState, OnChangeFn, SortingState, Table, VisibilityState } from '@tanstack/react-table';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import DataTableResetFilterButton from '@nb/components/table/DataTableResetFilterButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import { TableFilterChips, type TableFilterDef, TableFiltersButton } from '@nb/components/table/TableFilters';

type Props<T> = {
  rows: T[];
  columns: ColumnDef<T>[];
  timeline?: boolean;
  text: string;
  perPage: number;
  onPerPage: (n: number) => void;
  search: string;
  onSearch: (value: string) => void;
  searchPlaceholder: string;
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
  columnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>;
  columnVisibility?: VisibilityState;
  filters?: TableFilterDef[];
  hasFilters: boolean;
  resetActive: boolean;
  onReset: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  toolbarStart?: ReactNode;
  toolbarFilters?: ReactNode;
  aboveRows?: ReactNode;
  getStartedCard: ReactNode;
  mobileRows?: (table: Table<T>) => ReactNode;
  pager: ReactNode;
};

export function AuditDataTable<T>({
  rows,
  columns,
  timeline = false,
  text,
  perPage,
  onPerPage,
  search,
  onSearch,
  searchPlaceholder,
  sorting,
  onSortingChange,
  columnFilters = [],
  onColumnFiltersChange,
  columnVisibility,
  filters,
  hasFilters,
  resetActive,
  onReset,
  onRefresh,
  isRefreshing,
  toolbarStart,
  toolbarFilters,
  aboveRows,
  getStartedCard,
  mobileRows,
  pager,
}: Readonly<Props<T>>) {
  return (
    <>
      <DataTable
        data={rows}
        as={timeline ? 'div' : 'table'}
        className={timeline ? undefined : '!block'}
        inset={false}
        text={text}
        wrapperClassName={timeline ? 'gap-0 flex flex-col' : undefined}
        tableClassName={timeline ? 'px-8 pt-4' : undefined}
        tableCellClassName={timeline ? undefined : 'py-2 px-3'}
        columns={columns}
        sorting={sorting ?? []}
        setSorting={onSortingChange as never}
        manualSorting={true}
        manualPagination={true}
        pagination={{ pageIndex: 0, pageSize: perPage }}
        onPaginationChange={(p) => onPerPage(p.pageSize)}
        keepStateInLocalStorage={false}
        keepFiltersInLocalStorage={false}
        paginationPaddingClassName="hidden"
        manualFiltering={true}
        globalFilter={search}
        onGlobalFilterChange={onSearch}
        debounceSearch={false}
        manualColumnFiltering={true}
        columnFilters={columnFilters}
        onColumnFiltersChange={onColumnFiltersChange}
        columnVisibility={columnVisibility}
        hasServerSideFilters={hasFilters}
        showResetFilterButton={false}
        useRowId={true}
        aboveTable={(table) => (
          <>
            {filters && <TableFilterChips table={table} filters={filters} />}
            {aboveRows}
          </>
        )}
        mobileRows={mobileRows}
        searchPlaceholder={searchPlaceholder}
        getStartedCard={getStartedCard}
      >
        {(table) => (
          <>
            {toolbarStart}
            {filters && <TableFiltersButton table={table} filters={filters} />}
            {toolbarFilters}
            <DataTableRowsPerPage table={table} />
            <DataTableRefreshButton onClick={onRefresh} isRefreshing={isRefreshing} />
            <DataTableResetFilterButton table={table} hasServerSideFilters={resetActive} onClick={onReset} />
          </>
        )}
      </DataTable>
      {pager}
    </>
  );
}

export function AuditPager({ children }: { children: ReactNode }) {
  return <div className="p-default pb-8" data-testid="audit-pager">{children}</div>;
}
