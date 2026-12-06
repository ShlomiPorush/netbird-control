import type { Table } from '@tanstack/react-table';
import { NetworkRoutingPeerName } from '@nb/modules/networks/routing-peers/NetworkRoutingPeerName';
import {
  MasqueradeBadge,
  RouterStatus,
  type RouterRow,
  type RouterRowActions,
} from '@nb/modules/networks/routing-peers/NetworkRoutingPeersTable';
import { RoutingPeersActionCell } from '@nb/modules/networks/routing-peers/RoutingPeersActionCell';
import { cn } from '@/lib/cn';

export function RouterCards({ table, actions }: { table: Table<RouterRow>; actions: RouterRowActions }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => {
        const router = row.original;
        return (
          <div
            key={row.id}
            className={cn(
              'min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 p-3',
              router.enabled === false && 'opacity-60',
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="min-w-0 flex-1 -ml-3">
                <NetworkRoutingPeerName router={router} lookups={actions.lookups} />
              </div>
              {actions.onRemove && router.id && (
                <div className="shrink-0 -mr-1">
                  <RoutingPeersActionCell onRemove={() => actions.onRemove?.(router)} />
                </div>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-nb-gray-400">
              <RouterStatus enabled={router.enabled} />
              <span className="inline-flex items-center gap-1.5">
                Metric
                <span className="font-mono text-nb-gray-300">{typeof router.metric === 'number' ? router.metric : '-'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                Masquerade
                <MasqueradeBadge on={router.masquerade} />
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
