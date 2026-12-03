import type { Table } from '@tanstack/react-table';
import { ArrowRightLeft, GitCompareArrows, KeyRound, ShieldCheckIcon, SquarePenIcon, Trash2 } from 'lucide-react';
import Button from '@nb/components/Button';
import { useTenants } from '@nb/cloud/msp/contexts/TenantsProvider';
import { KEY_TINT } from '@nb/cloud/msp/table/TenantActionCell';
import { TenantNameCell } from '@nb/cloud/msp/table/TenantNameCell';
import { TenantPeersCell } from '@nb/cloud/msp/table/TenantPeersCell';
import { TenantPlanCell } from '@nb/cloud/msp/table/TenantPlanCell';
import { TenantPlanCostCell } from '@nb/cloud/msp/table/TenantPlanCostCell';
import { TenantUsersCell } from '@nb/cloud/msp/table/TenantUsersCell';
import { cn } from '@/lib/cn';
import { estimatedMonthlyCost, isManageableTenant, isPendingTenant, planCellState, tenantCredentialState } from '@/lib/mspTenants';
import type { MspTenant } from '@/lib/types';
import { ReadinessBadge, ReadinessList } from './ReadinessChip';
import { TenantStatusBadge } from './TenantStatusBadge';

export function TenantCards({ table }: { table: Table<MspTenant> }) {
  return (
    <div className="p-default flex flex-col gap-2.5" data-testid="tenant-cards">
      {table.getRowModel().rows.map((row) => (
        <TenantCard key={row.id} tenant={row.original} />
      ))}
    </div>
  );
}

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

function TenantCard({ tenant }: { tenant: MspTenant }) {
  const ctx = useTenants();
  const open = () => ctx.openEditTenantModal(tenant);
  const canManage = isManageableTenant(tenant.status);

  return (
    <div
      role="button"
      tabIndex={0}
      data-row-id={tenant.id}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) open();
      }}
      className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930 p-3 cursor-pointer transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <TenantNameCell tenant={tenant} />
        </div>
        <TenantStatusBadge status={tenant.status} />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-nb-gray-400">
        {planCellState(tenant.status, tenant.plan).kind !== 'none' && (
          <TenantPlanCell
            status={tenant.status}
            plan={tenant.plan}
            onUpgrade={() => ctx.openEditTenantModal(tenant, 'plan')}
          />
        )}
        {tenant.usage && (
          <>
            <TenantUsersCell tenant={tenant} />
            <TenantPeersCell tenant={tenant} />
          </>
        )}
        {estimatedMonthlyCost(tenant, ctx.plans) !== null && (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            Est. <TenantPlanCostCell tenant={tenant} plans={ctx.plans} currency={ctx.currency} /> / month
          </span>
        )}
        {tenant.readiness && <ReadinessBadge readiness={tenant.readiness} />}
      </div>
      {tenant.readiness && <ReadinessList readiness={tenant.readiness} className="mt-2.5" />}
      <div className="mt-3 flex flex-wrap items-center gap-1.5" onClick={stop}>
        {canManage && (
          <Button variant="secondary" size="xs" onClick={() => ctx.manageTenant(tenant)}>
            <ArrowRightLeft size={14} /> Manage
          </Button>
        )}
        {isPendingTenant(tenant.status) && (
          <Button
            variant="secondary"
            size="xs"
            onClick={() => ctx.openDomainVerificationModal(tenant)}
          >
            <ShieldCheckIcon size={14} /> Verify Domain
          </Button>
        )}
        {canManage && (
          <Button variant="secondary" size="xs" aria-label="Settings Sync" title="Settings Sync" onClick={() => ctx.openSettingsSyncModal(tenant)}>
            <GitCompareArrows size={14} />
          </Button>
        )}
        <Button variant="secondary" size="xs" aria-label="Tenant API Access" title="Tenant API Access" onClick={() => ctx.openTokenModal(tenant)}>
          <KeyRound size={14} className={cn(KEY_TINT[tenantCredentialState(tenant)])} />
        </Button>
        <Button variant="secondary" size="xs" aria-label="Edit" title="Edit" onClick={open}>
          <SquarePenIcon size={14} />
        </Button>
        <Button variant="secondary" size="xs" aria-label="Delete" title="Delete" className="hover:!text-red-400" onClick={() => ctx.deleteTenant(tenant)}>
          <Trash2 size={14} />
        </Button>
      </div>
    </div>
  );
}
