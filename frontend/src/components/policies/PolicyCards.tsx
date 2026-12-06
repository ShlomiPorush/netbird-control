import type { Table } from '@tanstack/react-table';
import CircleIcon from '@nb/assets/icons/CircleIcon';
import DescriptionWithTooltip from '@nb/components/ui/DescriptionWithTooltip';
import AccessControlActionCell from '@nb/modules/access-control/table/AccessControlActionCell';
import AccessControlDestinationsCell from '@nb/modules/access-control/table/AccessControlDestinationsCell';
import AccessControlDirectionCell from '@nb/modules/access-control/table/AccessControlDirectionCell';
import AccessControlProtoPortsCell from '@nb/modules/access-control/table/AccessControlProtoPortsCell';
import AccessControlSourcesCell from '@nb/modules/access-control/table/AccessControlSourcesCell';
import { cn } from '@nb/utils/helpers';
import { ProfileBadge } from './ProfileBadge';
import type { PolicyRow } from './policyRules';

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

export function PolicyCards({ table, onEdit, onDuplicate }: {
  table: Table<PolicyRow>;
  onEdit: (row: PolicyRow) => void;
  onDuplicate: (row: PolicyRow) => void;
}) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => (
        <PolicyCard key={row.id} row={row.original} onEdit={onEdit} onDuplicate={onDuplicate} />
      ))}
    </div>
  );
}

function PolicyCard({ row, onEdit, onDuplicate }: {
  row: PolicyRow;
  onEdit: (row: PolicyRow) => void;
  onDuplicate: (row: PolicyRow) => void;
}) {
  const open = () => onEdit(row);
  return (
    <div
      role="button"
      tabIndex={0}
      data-row-id={row.id}
      data-testid="policy-card"
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) open();
      }}
      className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930 p-3 cursor-pointer transition-colors"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <CircleIcon size={8} active={row.enabled} inactiveDot="gray" className="shrink-0" />
        <span className={cn('min-w-0 flex-1 break-words text-sm font-medium text-nb-gray-100', !row.enabled && 'opacity-60')}>
          {row.name || '(unnamed)'}
        </span>
        {row.profileName && <ProfileBadge profileName={row.profileName} />}
        <div className="shrink-0 -mr-4" onClick={stop}>
          <AccessControlActionCell row={row} onEdit={() => onEdit(row)} onDuplicate={() => onDuplicate(row)} />
        </div>
      </div>
      {row.description && (
        <div className="mt-1 min-w-0 pl-[18px]">
          <DescriptionWithTooltip text={row.description} className="text-xs" />
        </div>
      )}
      <div className={cn('mt-2.5 flex flex-wrap items-center gap-2 min-w-0', !row.enabled && 'opacity-60')}>
        <div onClick={stop}><AccessControlSourcesCell row={row} hideEdit /></div>
        <AccessControlDirectionCell bidirectional={row.bidirectional} />
        <div onClick={stop}><AccessControlDestinationsCell row={row} hideEdit /></div>
      </div>
      <div className={cn('mt-2 flex flex-wrap items-center gap-2 min-w-0', !row.enabled && 'opacity-60')}>
        <AccessControlProtoPortsCell protocol={row.protocol} ports={row.ports} />
      </div>
    </div>
  );
}
