import type { Table } from '@tanstack/react-table';
import { Checkbox } from '@nb/components/Checkbox';
import { ResourceActionCell } from '@nb/modules/networks/resources/ResourceActionCell';
import ResourceAddressCell from '@nb/modules/networks/resources/ResourceAddressCell';
import { ResourceEnabledCell } from '@nb/modules/networks/resources/ResourceEnabledCell';
import { ResourceGroupCell } from '@nb/modules/networks/resources/ResourceGroupCell';
import { ResourceTypeIcon } from '@nb/modules/networks/resources/ResourceNameCell';
import { ResourcePolicyCell } from '@nb/modules/networks/resources/ResourcePolicyCell';
import { cn } from '@/lib/cn';
import type { Resource } from '@/lib/types';
import type { ResourceRowActions } from './resourceActions';

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

export function ResourceCards({ table, actions, canSelect }: {
  table: Table<Resource>;
  actions: ResourceRowActions;
  canSelect: boolean;
}) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => (
        <ResourceCard
          key={row.id}
          resource={row.original}
          actions={actions}
          selected={canSelect && row.getIsSelected()}
          onSelect={canSelect ? (value) => row.toggleSelected(value) : undefined}
        />
      ))}
    </div>
  );
}

function ResourceCard({ resource, actions, selected, onSelect }: {
  resource: Resource;
  actions: ResourceRowActions;
  selected: boolean;
  onSelect?: (value: boolean) => void;
}) {
  const edit = actions.onEdit;
  const open = edit ? () => edit(resource, 'resource') : undefined;
  const label = resource.name || resource.id;

  return (
    <div
      role={open ? 'button' : undefined}
      tabIndex={open ? 0 : undefined}
      data-row-id={resource.id}
      onClick={open}
      onKeyDown={(e) => {
        if (open && e.key === 'Enter' && e.target === e.currentTarget) open();
      }}
      className={cn(
        'min-w-0 rounded-lg border p-3 transition-colors',
        open && 'cursor-pointer active:bg-nb-gray-930',
        selected ? 'border-netbird/50 bg-netbird/5 dark:bg-netbird/10' : 'border-nb-gray-900 bg-white dark:bg-nb-gray-940',
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {onSelect && (
          <span className="shrink-0 flex" onClick={stop}>
            <Checkbox
              checked={selected}
              variant="tableCell"
              onCheckedChange={(value) => onSelect(!!value)}
              aria-label={`Select ${label}`}
            />
          </span>
        )}
        <div className={cn('flex items-center justify-center rounded-md h-9 w-9 shrink-0 bg-nb-gray-900', resource.enabled === false && 'opacity-50')}>
          <ResourceTypeIcon type={resource.type} />
        </div>
        <div className={cn('min-w-0 flex-1', resource.enabled === false && 'opacity-50')}>
          <div className="break-words text-sm font-medium text-nb-gray-100">{label}</div>
          {resource.description && <div className="break-words text-xs text-nb-gray-400">{resource.description}</div>}
        </div>
        <ResourceEnabledCell
          resource={resource}
          onToggle={actions.onToggle ? () => actions.onToggle?.(resource) : undefined}
        />
        <div className="shrink-0 -mr-1" onClick={stop}>
          <ResourceActionCell resource={resource} actions={actions} />
        </div>
      </div>
      <div className={cn('mt-2 min-w-0', resource.enabled === false && 'opacity-50')} onClick={stop}>
        <ResourceAddressCell resource={resource} />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2" onClick={stop}>
        <ResourceGroupCell
          resource={resource}
          canOpenGroup={actions.canOpenGroup}
          onEdit={open}
        />
        <ResourcePolicyCell
          resource={resource}
          unknown={actions.policiesUnknown}
          onConfigure={edit ? () => edit(resource, 'access') : undefined}
        />
      </div>
    </div>
  );
}
