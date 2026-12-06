import { Link } from 'react-router-dom';
import { AlertTriangle, Combine, Share2 } from 'lucide-react';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import type { ResourceConflict } from '@/lib/types';
import type { MergeRow } from './ResourceBulkModals';

const sameAddress = (conflict: ResourceConflict) => {
  const addresses = conflict.resources.map((r) => (r.address || '').trim().toLowerCase());
  return addresses.every((a) => a === addresses[0]);
};

export function ConflictBanner({ conflict, canMerge, onMerge }: {
  conflict: ResourceConflict;
  canMerge: boolean;
  onMerge: (rows: MergeRow[]) => void;
}) {
  const names = conflict.resources.map((r) => `"${r.name}"`);
  const shown = names.slice(0, 3).join(' + ') + (names.length > 3 ? ` +${names.length - 3} more` : '');
  const mergeable = sameAddress(conflict);
  const rows = conflict.resources.map((r) => ({
    id: r.id,
    name: r.name,
    address: r.address,
    networkId: r.networkId || conflict.networkId,
    networkName: r.networkName || conflict.networkName,
  }));
  const writtenAs = [...new Set(conflict.resources.map((r) => r.address))].join(', ');

  return (
    <Callout
      variant="error"
      className="mb-5 [&>div]:min-w-0 [&>div]:flex-1"
      icon={<AlertTriangle size={16} className="shrink-0 relative top-[2px]" />}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1 font-medium">
            {conflict.crossNetwork ? 'Cross-Network Address Conflict: ' : 'Address Conflict: '}
            {shown} all point at <span className="font-mono">{conflict.address}</span>
          </span>
          {canMerge && mergeable && (
            <Button
              variant="primary"
              size="xs"
              title={conflict.crossNetwork ? 'Merges across the networks - after it, all traffic to this address routes via the surviving network' : undefined}
              onClick={() => onMerge(rows)}
            >
              <Combine size={13} /> Merge Into One
            </Button>
          )}
        </div>
        {canMerge && !mergeable && (
          <p>{`These resources' addresses are written differently (${writtenAs}), so they can't be merged automatically.`}</p>
        )}
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
          <span className="w-28 shrink-0 pt-1 text-xs font-medium text-nb-gray-400">Fighting Over It</span>
          <span className="flex flex-wrap gap-1.5 min-w-0 flex-1">
            {conflict.resources.map((r) => (
              <Link
                key={r.id}
                to={`/networks/${encodeURIComponent(r.networkId || conflict.networkId)}?resource=${encodeURIComponent(r.id)}`}
                title="Open this resource to edit or delete it"
              >
                <Badge variant="gray" useHover className="gap-1.5 cursor-pointer">
                  <Share2 size={11} /> {r.name}
                  {conflict.crossNetwork && r.networkName && <span className="text-nb-gray-400">- {r.networkName}</span>}
                </Badge>
              </Link>
            ))}
          </span>
        </div>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
          <span className="w-28 shrink-0 pt-1 text-xs font-medium text-nb-gray-400">Affected Users</span>
          <span className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
            {conflict.overlapCount === -1 ? (
              <span className="font-medium">Everyone on the network</span>
            ) : (
              <>
                {conflict.overlapUsers.map((u) => (
                  <Badge key={u} variant="red" dir="auto">{u}</Badge>
                ))}
                {conflict.overlapCount > conflict.overlapUsers.length && (
                  <span className="text-xs">+{conflict.overlapCount - conflict.overlapUsers.length} more</span>
                )}
              </>
            )}
            {conflict.sharedGroups.length > 0 && (
              <span dir="auto" className="text-xs text-nb-gray-400">
                via shared group{conflict.sharedGroups.length === 1 ? '' : 's'}: {conflict.sharedGroups.join(', ')}
              </span>
            )}
            {conflict.note && <span className="text-xs text-nb-gray-400">({conflict.note})</span>}
          </span>
        </div>
        <p className="border-t border-red-400/20 pt-2.5 text-[0.8rem]">
          {conflict.crossNetwork ? (
            <>These users can reach <span className="font-mono">{conflict.address}</span> through resources in more than one network. Their device picks ONE network's route - only that network's rules apply, and the winner can change. Merging keeps one resource with ALL the access rules; note that afterwards all traffic to this address routes through the surviving resource's network. Click a resource above to open it directly.</>
          ) : (
            <>These users can reach <span className="font-mono">{conflict.address}</span> through more than one of the resources above, so NetBird picks one at random for them - their access may randomly fail. Merging keeps one resource with all the access rules, which fixes it without changing who has access.</>
          )}
        </p>
      </div>
    </Callout>
  );
}
