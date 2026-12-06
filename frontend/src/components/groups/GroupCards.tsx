import type { Table } from '@tanstack/react-table';
import { useNavigate } from 'react-router-dom';
import CircleIcon from '@nb/assets/icons/CircleIcon';
import Badge from '@nb/components/Badge';
import { Checkbox } from '@nb/components/Checkbox';
import { GroupBadgeIcon } from '@nb/components/ui/GroupBadgeIcon';
import type { Group } from '@nb/interfaces/Group';
import GroupsActionCell from '@nb/modules/groups/table/GroupsActionCell';
import { cn, singularize } from '@nb/utils/helpers';
import type { NbGroup } from '@/lib/types';
import { GROUP_TAB_ICONS } from './groupIcons';
import { GROUP_TABS, groupDeleteBlockedReason, groupInUse, groupTabHref } from './groupRules';

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

export function GroupCards({ table, canDelete }: { table: Table<NbGroup>; canDelete: boolean }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => (
        <GroupCard
          key={row.id}
          group={row.original}
          selected={row.getIsSelected() && row.getCanSelect()}
          onSelect={canDelete ? (value) => row.toggleSelected(value) : undefined}
          selectable={row.getCanSelect()}
          canDelete={canDelete}
        />
      ))}
    </div>
  );
}

function GroupCard({ group, selected, onSelect, selectable, canDelete }: {
  group: NbGroup;
  selected: boolean;
  onSelect?: (value: boolean) => void;
  selectable: boolean;
  canDelete: boolean;
}) {
  const navigate = useNavigate();
  const open = () => navigate(`/groups/${encodeURIComponent(group.id)}`);
  const inUse = groupInUse(group);
  const counts = GROUP_TABS.filter((t) => (group[t.countKey] || 0) > 0);

  return (
    <div
      role="link"
      tabIndex={0}
      data-row-id={group.id}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) open();
      }}
      className={cn(
        'min-w-0 rounded-lg border p-3 cursor-pointer transition-colors',
        selected ? 'border-netbird/50 bg-netbird/5 dark:bg-netbird/10' : 'border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930',
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {onSelect && (
          <span className="shrink-0 flex" onClick={stop}>
            <Checkbox
              checked={selected}
              disabled={!selectable}
              variant="tableCell"
              onCheckedChange={(value) => onSelect(!!value)}
              aria-label={`Select ${group.name}`}
              title={selectable ? undefined : groupDeleteBlockedReason(group)}
            />
          </span>
        )}
        <GroupBadgeIcon id={group.id} issued={group.issued as Group['issued']} size={14} />
        <span className="min-w-0 flex-1 break-words text-sm font-medium text-nb-gray-100">{group.name}</span>
        <CircleIcon size={8} active={inUse} inactiveDot="gray" className="shrink-0" />
        <div className="shrink-0 -mr-4" onClick={stop}>
          <GroupsActionCell group={group} canDelete={canDelete} />
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5" onClick={stop}>
        {counts.map((t) => (
          <Badge
            key={t.key}
            variant="gray"
            useHover
            className="gap-1.5 cursor-pointer"
            onClick={() => navigate(groupTabHref(group.id, t.key))}
          >
            {GROUP_TAB_ICONS[t.key](10)}
            {singularize(t.label, group[t.countKey])}
          </Badge>
        ))}
        {!inUse && <span className="text-xs text-nb-gray-400">Unused</span>}
      </div>
    </div>
  );
}
