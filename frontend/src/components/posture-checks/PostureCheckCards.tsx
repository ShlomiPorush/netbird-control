import type { Table } from '@tanstack/react-table';
import CircleIcon from '@nb/assets/icons/CircleIcon';
import DescriptionWithTooltip from '@nb/components/ui/DescriptionWithTooltip';
import { PostureCheckActionCell } from '@nb/modules/posture-checks/table/cells/PostureCheckActionCell';
import { PostureCheckChecksCell } from '@nb/modules/posture-checks/table/cells/PostureCheckChecksCell';
import { PostureCheckPolicyUsageCell } from '@nb/modules/posture-checks/table/cells/PostureCheckPolicyUsageCell';
import type { Policy } from '@/lib/types';
import type { PostureCheckRow } from './postureCheckRows';

export function PostureCheckCards({ table, onOpen, onOpenPolicy }: {
  table: Table<PostureCheckRow>;
  onOpen: (row: PostureCheckRow) => void;
  onOpenPolicy: (policy: Policy) => void;
}) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => (
        <PostureCheckCard key={row.id} row={row.original} onOpen={onOpen} onOpenPolicy={onOpenPolicy} />
      ))}
    </div>
  );
}

function PostureCheckCard({ row, onOpen, onOpenPolicy }: {
  row: PostureCheckRow;
  onOpen: (row: PostureCheckRow) => void;
  onOpenPolicy: (policy: Policy) => void;
}) {
  const open = () => onOpen(row);
  return (
    <div
      role="button"
      tabIndex={0}
      data-row-id={row.id}
      data-testid="posture-check-card"
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) open();
      }}
      className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930 p-3 cursor-pointer transition-colors"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <CircleIcon size={8} active={row.active} inactiveDot="gray" className="shrink-0" />
        <span className="min-w-0 flex-1 break-words text-sm font-medium text-nb-gray-100">{row.name}</span>
        <div className="shrink-0 -mr-4" onClick={(e) => e.stopPropagation()}>
          <PostureCheckActionCell check={row} />
        </div>
      </div>
      {row.description && (
        <div className="mt-1 min-w-0 pl-[18px]">
          <DescriptionWithTooltip text={row.description} className="text-xs" />
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-3 min-w-0">
        <PostureCheckChecksCell check={row} disableHover />
        <PostureCheckPolicyUsageCell check={row} onOpenPolicy={onOpenPolicy} />
      </div>
    </div>
  );
}
