import type { SortingState } from '@tanstack/react-table';

export interface SortOption {
  id: string;
  label: string;
}

export function leadingSort(sorting: SortingState, options: SortOption[]): { id: string; desc: boolean } {
  const lead = sorting[0];
  if (lead && options.some((o) => o.id === lead.id)) return { id: lead.id, desc: lead.desc };
  return { id: options[0]?.id ?? '', desc: false };
}

export const sortByColumn = (id: string): SortingState => [{ id, desc: false }];

export function flipSortDirection(sorting: SortingState, options: SortOption[]): SortingState {
  const lead = leadingSort(sorting, options);
  return [{ id: lead.id, desc: !lead.desc }];
}
