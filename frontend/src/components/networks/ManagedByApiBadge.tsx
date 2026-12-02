import Badge from '@nb/components/Badge';
import { AlertTriangle, Link2 } from 'lucide-react';
import { TapTooltip } from '@/components/policies/TapTooltip';

const MANAGED_TEXT = 'Remote Access adds and removes servers in this network for launch links. Only admins can delete them.';

export function ManagedByApiBadge() {
  return (
    <TapTooltip label={MANAGED_TEXT} content={<div className="max-w-xs text-xs">{MANAGED_TEXT}</div>}>
      <Badge variant="blue" className="gap-1 whitespace-nowrap py-0.5 px-2 text-[0.68rem] cursor-help">
        <Link2 size={11} /> Managed By Remote Access
      </Badge>
    </TapTooltip>
  );
}

export function ConflictBadge({ count }: { count: number }) {
  const text = `${count} address conflict${count === 1 ? '' : 's'} - duplicate resources with overlapping users. Open the network to fix.`;
  return (
    <TapTooltip label={text} content={<div className="max-w-xs text-xs">{text}</div>}>
      <Badge variant="red" className="gap-1 whitespace-nowrap py-0.5 px-2 text-[0.68rem] font-semibold uppercase tracking-wide cursor-help">
        <AlertTriangle size={11} /> {count > 1 ? `Conflicts ${count}` : 'Conflict'}
      </Badge>
    </TapTooltip>
  );
}
