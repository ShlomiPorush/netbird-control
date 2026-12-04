import { IconSortAscending, IconSortDescending } from '@tabler/icons-react';
import type { SortingState } from '@tanstack/react-table';
import { ArrowDownUp } from 'lucide-react';
import Button from '@nb/components/Button';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { cn } from '@nb/utils/helpers';
import { flipSortDirection, leadingSort, sortByColumn, type SortOption } from '@/lib/tableSort';

type Props = {
  options: SortOption[];
  sorting: SortingState;
  onSortingChange: (next: SortingState) => void;
  className?: string;
};

export function MobileSortSelect({ options, sorting, onSortingChange, className }: Props) {
  const lead = leadingSort(sorting, options);
  const direction = lead.desc ? 'Sort Descending' : 'Sort Ascending';
  return (
    <div className={cn('flex items-center gap-2 min-w-0', className)} data-testid="mobile-sort">
      <SelectDropdown
        value={lead.id}
        onChange={(id) => onSortingChange(sortByColumn(id))}
        options={options.map((o) => ({ value: o.id, label: o.label, icon: ArrowDownUp }))}
        variant="secondary"
        className="w-[200px]"
        popoverWidth={200}
        data-testid="mobile-sort-column"
      />
      <Button
        variant="secondary"
        className="!px-3"
        aria-label={direction}
        title={direction}
        onClick={() => onSortingChange(flipSortDirection(sorting, options))}
        data-testid="mobile-sort-direction"
      >
        {lead.desc ? <IconSortDescending size={16} /> : <IconSortAscending size={16} />}
      </Button>
    </div>
  );
}
