import { useState } from 'react';
import { Check, GitCompareArrows, Loader2 } from 'lucide-react';
import Button from '@nb/components/Button';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { useEditorConfirm } from '@/components/proxy/EditorConfirm';
import { cn } from '@/lib/cn';
import { isDriftInSync, isReferenceOnlyDriftRow } from '@/lib/mspTenants';
import { useApplyTenantDefaults } from '@/lib/mutations';
import { useTenantDrift } from '@/lib/queries';
import type { MspTenant } from '@/lib/types';

export function SettingsSyncModal({ tenant, onClose }: { tenant: MspTenant; onClose: () => void }) {
  const drift = useTenantDrift(tenant.id);
  const apply = useApplyTenantDefaults();
  const { ask, dialog } = useEditorConfirm();
  const [error, setError] = useState('');

  const name = tenant.name || tenant.domain;
  const items = drift.data?.items || [];
  const inSync = isDriftInSync(items);

  const doApply = async () => {
    const ok = await ask(
      {
        title: 'Apply Tenant Defaults?',
        message: `This applies the Tenant Defaults profile (Settings - Tenant Defaults) to ${name}, replacing its Event Filtering, Blocklist and Data Retention, and the tenant's NetBird account settings (login expiration, peer approval, groups propagation and more). The tenant's own entries for those are overwritten. Webhook tokens are not touched. This can't be undone.`,
      },
      'Apply',
      { danger: true },
    );
    if (!ok) return;
    setError('');
    try {
      await apply.mutateAsync(tenant.id);
      await drift.refetch();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal open onOpenChange={(next) => { if (!next && !apply.isPending) onClose(); }}>
      <ModalContent maxWidthClass="max-w-xl" data-testid="tenant-settings-sync">
        <ModalHeader
          icon={<GitCompareArrows size={18} />}
          title="Settings Sync"
          description={`${name} - this tenant's configuration compared with the Tenant Defaults profile.`}
          color="netbird"
        />
        <div className="px-8 pb-6 flex flex-col gap-4">
          {drift.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-nb-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : drift.isError ? (
            <div className="rounded-md border border-nb-gray-800/70 bg-nb-gray-900/70 px-4 py-3 text-[0.8rem] text-nb-gray-300" data-testid="tenant-settings-sync-load-error">
              Couldn't load the comparison: {(drift.error as Error).message}
            </div>
          ) : (
            <>
              <div
                className={cn('flex items-center gap-2 text-[0.82rem]', inSync ? 'text-green-500' : 'text-amber-500')}
                data-testid="tenant-settings-sync-state"
              >
                {inSync
                  ? <><Check size={15} className="shrink-0" /> In sync with the defaults.</>
                  : <><span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" /> Some settings differ from the defaults.</>}
              </div>

              <div className="rounded-md border border-nb-gray-900 bg-nb-gray-920/30 overflow-hidden">
                <div className="grid grid-cols-[1.5fr_1fr_1fr] gap-3 px-4 py-2 border-b border-nb-gray-900 text-[0.68rem] font-medium uppercase tracking-wide text-nb-gray-400">
                  <span>Setting</span><span>Default</span><span>Tenant</span>
                </div>
                <div className="divide-y divide-nb-gray-900 max-h-[360px] overflow-y-auto">
                  {items.map((row) => {
                    const referenceOnly = isReferenceOnlyDriftRow(row);
                    return (
                      <div key={row.key} className="grid grid-cols-[1.5fr_1fr_1fr] gap-3 px-4 py-2.5 items-center">
                        <span className="flex items-center gap-2 min-w-0">
                          {row.match
                            ? <Check size={15} className="shrink-0 text-green-500" />
                            : <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />}
                          <span className="truncate text-[0.82rem] text-nb-gray-200" title={row.label}>{row.label}</span>
                        </span>
                        <span className="truncate text-[0.8rem] text-nb-gray-400" title={row.main}>{row.main || '-'}</span>
                        <span
                          className={cn('truncate text-[0.8rem]', row.match ? 'text-nb-gray-400' : 'text-amber-500')}
                          title={referenceOnly ? undefined : row.tenant}
                        >
                          {referenceOnly ? (row.match ? 'Configured' : 'Not Configured') : (row.tenant || '-')}
                        </span>
                      </div>
                    );
                  })}
                  {!items.length && (
                    <div className="px-4 py-4 text-center text-xs text-nb-gray-400">Nothing to compare.</div>
                  )}
                </div>
              </div>

              <p className="text-[0.78rem] text-nb-gray-400">
                Apply replaces this tenant's Event Filtering, Blocklist, Data Retention and NetBird account
                settings with the Tenant Defaults profile. Webhook tokens are shown for reference only and are never overwritten.
              </p>
            </>
          )}
          {error && <p className="text-sm text-red-500" data-testid="tenant-settings-sync-error">{error}</p>}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            <Button variant="secondary" onClick={onClose} disabled={apply.isPending}>Close</Button>
            <Button
              variant="primary"
              onClick={doApply}
              disabled={apply.isPending || drift.isLoading || drift.isError}
              data-testid="tenant-settings-sync-apply"
            >
              {apply.isPending ? 'Applying…' : 'Apply Defaults'}
            </Button>
          </div>
        </ModalFooter>
        {dialog}
      </ModalContent>
    </Modal>
  );
}
