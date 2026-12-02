import { useViewer } from '@/contexts/ViewerContext';
import { ApiError } from '@/lib/api';
import type { Network, ResourceConflict } from '@/lib/types';

export function useNetworkRights() {
  const { tenantAdmin, can } = useViewer();
  const canManage = tenantAdmin || can('networks.manage');
  return {
    tenantAdmin,
    canManage,
    canOpenPeer: canManage || can('peers.all'),
    canChange: (network?: Pick<Network, 'managedByApi'>) => !network?.managedByApi || tenantAdmin,
  };
}

export const networkHref = (id: string, tab?: string) =>
  `/networks/${encodeURIComponent(id)}${tab ? `?tab=${tab}` : ''}`;

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function conflictCounts(conflicts: ResourceConflict[]) {
  const counts = new Map<string, number>();
  for (const c of conflicts) {
    for (const n of c.networks?.length ? c.networks : [{ id: c.networkId, name: c.networkName }]) {
      counts.set(n.id, (counts.get(n.id) || 0) + 1);
    }
  }
  return counts;
}

export function deleteNetworkMessage(network: Network) {
  const parts: string[] = [];
  if (network.resources) parts.push(`${network.resources} resource${network.resources === 1 ? '' : 's'}`);
  if (network.routingPeers) parts.push(`${network.routingPeers} routing peer${network.routingPeers === 1 ? '' : 's'}`);
  const extra = parts.length ? ` This also removes ${parts.join(' and ')} and the access policies created for them.` : '';
  const launch = network.managedByApi
    ? ' Remote Access uses this network for servers added by launch links. Deleting it removes the servers it added, disconnects anyone using them, and turns adding servers off.'
    : '';
  return `"${network.name || network.id}" will be permanently deleted.${launch || extra} This can't be undone.`;
}

export const isDefiniteRefusal = (error: unknown) =>
  error instanceof ApiError && error.status >= 400 && error.status < 500;
