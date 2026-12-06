import { useState } from 'react';
import { Check, KeyRound } from 'lucide-react';
import Button from '@nb/components/Button';
import Card from '@nb/components/Card';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { Label } from '@nb/components/Label';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { useEditorConfirm } from '@/components/proxy/EditorConfirm';
import { cn } from '@/lib/cn';
import { formatTimestamp } from '@/lib/logfmt';
import { daysUntil } from '@/lib/mspTenants';
import { useProvisionTenant, useSetTenantToken } from '@/lib/mutations';
import { useMspStatus } from '@/lib/queries';
import type { MspTenant } from '@/lib/types';

export function TenantApiAccessModal({ tenant, onClose }: { tenant: MspTenant; onClose: () => void }) {
  const msp = useMspStatus().data;
  const provision = useProvisionTenant();
  const save = useSetTenantToken();
  const { ask, dialog } = useEditorConfirm();
  const [token, setToken] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [provisioned, setProvisioned] = useState<{ serviceUser: string; expiresAt: string } | null>(null);
  const [error, setError] = useState('');

  const name = tenant.name || tenant.domain;
  const canProvision = !!msp?.hasProvisioningToken;
  const su = tenant.serviceUser;
  const busy = provision.isPending || save.isPending;

  const doProvision = async () => {
    setError('');
    try {
      setProvisioned(await provision.mutateAsync(tenant.id));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const saveToken = async () => {
    setError('');
    try {
      await save.mutateAsync({ id: tenant.id, token: token.trim() });
      setToken('');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const clearToken = async () => {
    const ok = await ask(
      {
        title: 'Clear Tenant Token?',
        message: `The app loses management access to ${name} until a new token is provisioned or saved. The service user in NetBird is not removed.`,
      },
      'Clear Token',
      { danger: true },
    );
    if (!ok) return;
    setError('');
    try {
      await save.mutateAsync({ id: tenant.id, token: '' });
      setToken('');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal open onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      <ModalContent maxWidthClass="max-w-xl" data-testid="tenant-api-access">
        <ModalHeader
          icon={<KeyRound size={18} />}
          title="Tenant API Access"
          description={`${name} - the credentials used for all management calls to this tenant.`}
          color="netbird"
        />
        <div className="px-8 pb-6 flex flex-col gap-4">
          {provisioned ? (
            <div className="flex items-start gap-3 rounded-md border border-green-500/30 bg-green-500/5 p-3.5" data-testid="tenant-api-access-provisioned">
              <Check size={20} className="text-green-500 shrink-0" />
              <div className="text-sm">
                <div className="font-medium text-nb-gray-100">Provisioned</div>
                <div className="mt-0.5 text-[0.8rem] text-nb-gray-400">
                  Service user "{provisioned.serviceUser}" is set up in the tenant. Its token is stored and expires {formatTimestamp(provisioned.expiresAt)}, and it is rotated automatically before that.
                </div>
              </div>
            </div>
          ) : (
            <>
              {su ? (
                <Card className="w-full">
                  <Card.List>
                    <Card.ListItem label="Service User" value={su.name} />
                    <Card.ListItem label="Last Rotated" value={su.rotatedAt ? formatTimestamp(su.rotatedAt) : '-'} />
                    <Card.ListItem
                      label="Token Expires"
                      value={su.expiresAt ? (
                        <span className={cn(daysUntil(su.expiresAt) < 30 && 'text-amber-500')}>
                          {formatTimestamp(su.expiresAt)} ({daysUntil(su.expiresAt)} days)
                        </span>
                      ) : '-'}
                    />
                  </Card.List>
                </Card>
              ) : (
                <div className="rounded-md border border-nb-gray-800/70 bg-nb-gray-900/70 px-4 py-3 text-[0.8rem] text-nb-gray-300">
                  No managed service user yet. Provisioning creates a service user named like this app inside the
                  tenant, issues it a 365-day token and stores it here. Rotation is automatic from then on.
                  {tenant.hasApiToken && ' A manually pasted token is in use now.'}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={doProvision}
                  disabled={busy || !canProvision}
                  data-testid="tenant-api-access-provision"
                >
                  <KeyRound size={15} /> {provision.isPending ? 'Provisioning…' : su ? 'Rotate Now' : 'Provision Automatically'}
                </Button>
                {!canProvision && (
                  <span className="text-[0.78rem] text-amber-500">
                    Requires the MSP Provisioning Token (Settings - NetBird API).
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setManualOpen((o) => !o)}
                className="self-start text-[0.8rem] text-nb-gray-400 hover:text-netbird transition-colors"
                data-testid="tenant-api-access-manual"
              >
                {manualOpen ? 'Hide Manual Token' : 'Manual Token (Advanced)'}
              </button>
              {manualOpen && (
                <div className="flex flex-col gap-3">
                  <div>
                    <Label>Access Token</Label>
                    <HelpText>
                      A personal access token created inside the tenant (Team - Service Users). It is write-only and is not rotated automatically, so prefer provisioning.
                    </HelpText>
                    <Input
                      type="password"
                      autoComplete="new-password"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      placeholder={tenant.hasApiToken ? '•••• configured' : 'nbp_...'}
                      data-testid="tenant-api-access-token"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button variant="secondary" size="xs" onClick={saveToken} disabled={busy || !token.trim()} data-testid="tenant-api-access-save">
                      Save Token
                    </Button>
                    {tenant.hasApiToken && (
                      <Button variant="danger" size="xs" onClick={clearToken} disabled={busy} data-testid="tenant-api-access-clear">
                        Clear Token
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
          {error && <p className="text-sm text-red-500" data-testid="tenant-api-access-error">{error}</p>}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Close</Button>
          </div>
        </ModalFooter>
        {dialog}
      </ModalContent>
    </Modal>
  );
}
