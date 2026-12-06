import { useEffect, useMemo, useRef } from 'react';
import { useViewer } from '@/contexts/ViewerContext';
import { useMspStatus, useMspSwitcher, useMspTenants } from '@/lib/queries';
import { currentLaunchLink, getTenantMode, switchAccount } from '@/lib/api';

export function useTenantFallback() {
  const tenant = getTenantMode();
  const targets = useSwitchTargets(!!tenant);
  const tenantId = tenant?.id;
  const fellBack = useRef(false);
  useEffect(() => {
    if (fellBack.current) return;
    if (tenantId && targets.ready && !targets.known.has(tenantId)) {
      fellBack.current = true;
      switchAccount(null, currentLaunchLink() || '/');
    }
  }, [tenantId, targets]);
  return { tenant, targets };
}

export function useSwitchTargets(enabled: boolean) {
  const switcher = useMspSwitcher(enabled);
  const tenants = useMspTenants(enabled);
  return useMemo(() => {
    const switcherItems = switcher.data || [];
    const tenantRows = (tenants.data || []).filter((t) => String(t.status).toLowerCase() !== 'invited');
    const rows = tenantRows.map((t) => {
      const s = switcherItems.find((x) => x.id === t.id || x.accountId === t.id || (x.domain && x.domain === t.domain));
      return { id: s ? s.id : t.id, name: t.name || t.domain, domain: t.domain };
    });
    for (const s of switcherItems) {
      if (!rows.some((r) => r.id === s.id)) rows.push({ id: s.id, name: s.name || s.domain, domain: s.domain });
    }
    const known = new Set<string>();
    for (const s of switcherItems) { known.add(s.id); if (s.accountId) known.add(s.accountId); }
    for (const t of tenantRows) known.add(t.id);
    const loading = switcher.isLoading || tenants.isLoading;
    const nameOf = (id: string) => {
      const s = switcherItems.find((x) => x.accountId === id);
      const t = tenantRows.find((x) => x.id === id);
      return rows.find((r) => r.id === id)?.name || (s && (s.name || s.domain)) || (t && (t.name || t.domain))
        || (loading ? 'Loading…' : id);
    };
    return { rows, known, nameOf, ready: switcher.isSuccess && tenants.isSuccess };
  }, [switcher.data, tenants.data, switcher.isLoading, tenants.isLoading, switcher.isSuccess, tenants.isSuccess]);
}

export function useTenantSwitcher() {
  const { restricted, can } = useViewer();
  const mspEligible = !restricted || can('tenants.support');
  const msp = useMspStatus(mspEligible).data;
  const inTenant = getTenantMode();
  const show = mspEligible && (msp?.available === true || !!inTenant);
  const targets = useSwitchTargets(show);
  return { show, msp, inTenant, targets, switchTo: (t: { id: string } | null) => switchAccount(t) };
}
