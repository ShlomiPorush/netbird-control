export type OpsPage = 'health' | 'remote' | 'automation' | 'profiles' | 'access' | 'blocklist' | 'filtering' | 'cleanup';

export const OPS_PATHS: Record<OpsPage, string> = {
  health: '/operations/health',
  remote: '/operations/remote-access',
  automation: '/operations/automation',
  profiles: '/operations/access-profiles',
  access: '/operations/network-access',
  blocklist: '/operations/blocklist',
  filtering: '/operations/event-filtering',
  cleanup: '/operations/cleanup',
};

const isOpsPage = (v: string | null): v is OpsPage => !!v && Object.keys(OPS_PATHS).includes(v);

export function opsPageAvailable(page: OpsPage, inTenant: boolean): boolean {
  return !(inTenant && page === 'remote');
}

export function legacyOperationsPath(search: string, inTenant: boolean): string {
  const params = new URLSearchParams(search);
  const tab = params.get('tab');
  if (tab === 'posture') return '/posture-checks';
  params.delete('tab');
  const page: OpsPage = isOpsPage(tab) && opsPageAvailable(tab, inTenant) ? tab : 'health';
  const rest = params.toString();
  return rest ? `${OPS_PATHS[page]}?${rest}` : OPS_PATHS[page];
}
