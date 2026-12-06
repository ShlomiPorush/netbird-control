import type { Table } from '@tanstack/react-table';
import { useNavigate } from 'react-router-dom';
import CircleIcon from '@nb/assets/icons/CircleIcon';
import NetworkActionCell from '@nb/modules/networks/table/NetworkActionCell';
import { NetworkPolicyCell } from '@nb/modules/networks/table/NetworkPolicyCell';
import { NetworkResourceCell } from '@nb/modules/networks/table/NetworkResourceCell';
import NetworkRoutingPeerCell from '@nb/modules/networks/table/NetworkRoutingPeerCell';
import type { NetworkRowActions } from '@nb/modules/networks/table/NetworksTable';
import type { Network } from '@/lib/types';
import { ConflictBadge, ManagedByApiBadge } from './ManagedByApiBadge';
import { networkHref } from './networkRules';

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

export function NetworkCards({ table, actions }: { table: Table<Network>; actions: NetworkRowActions }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => (
        <NetworkCard key={row.id} network={row.original} actions={actions} />
      ))}
    </div>
  );
}

function NetworkCard({ network, actions }: { network: Network; actions: NetworkRowActions }) {
  const navigate = useNavigate();
  const open = () => navigate(networkHref(network.id));
  const conflicts = actions.conflicts.get(network.id) || 0;
  const editable = actions.canEditNetwork(network);

  return (
    <div
      role="link"
      tabIndex={0}
      data-row-id={network.id}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) open();
      }}
      className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930 p-3 cursor-pointer transition-colors"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <CircleIcon size={8} active={(network.routingPeers ?? 0) > 0} inactiveDot="gray" className="shrink-0" />
        <span className="min-w-0 flex-1 break-words text-sm font-medium text-nb-gray-100">{network.name || network.id}</span>
        <div className="shrink-0 -mr-4" onClick={stop}>
          <NetworkActionCell
            network={network}
            onEdit={editable ? () => actions.onEdit(network) : undefined}
            onDelete={editable ? () => actions.onDelete(network) : undefined}
          />
        </div>
      </div>
      {network.description && (
        <div className="mt-1 break-words text-xs text-nb-gray-400">{network.description}</div>
      )}
      {(network.managedByApi || conflicts > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5" onClick={stop}>
          {network.managedByApi && <ManagedByApiBadge />}
          {conflicts > 0 && <ConflictBadge count={conflicts} />}
        </div>
      )}
      <div className="mt-2.5 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-xs text-nb-gray-400" onClick={stop}>
        <span>Resources</span>
        <NetworkResourceCell network={network} />
        <span>Policies</span>
        <div><NetworkPolicyCell network={network} /></div>
        <span>Routing Peers</span>
        <NetworkRoutingPeerCell network={network} />
      </div>
    </div>
  );
}
