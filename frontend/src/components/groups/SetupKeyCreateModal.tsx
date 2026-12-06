import { useState } from 'react';
import { Check, Copy, FolderGit2, Globe, KeyRound, Loader2, PlusCircle, PowerOff, Repeat } from 'lucide-react';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import FancyToggleSwitch from '@nb/components/FancyToggleSwitch';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { Label } from '@nb/components/Label';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import { useReturnFocusToOpener } from '@/lib/useReturnFocusToOpener';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { cn } from '@nb/utils/helpers';
import { FormField } from '@/components/access/AccessFormParts';
import { copyText } from '@/lib/copyText';
import { useCreateSetupKey } from '@/lib/mutations';
import type { SetupKeyResult } from '@/lib/types';

function CopyKeyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!(await copyText(value))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return (
    <Button variant="secondary" size="xs" className="shrink-0 !px-3" onClick={copy}
      title={copied ? 'Copied!' : 'Copy Setup Key'} aria-label={copied ? 'Copied' : 'Copy Setup Key'}>
      {copied ? <Check size={15} className="text-green-500" /> : <Copy size={15} />}
    </Button>
  );
}

export function SetupKeyCreateModal({ group, onClose }: { group: { id: string; name: string }; onClose: () => void }) {
  const create = useCreateSetupKey();
  const isAll = group.name === 'All';
  const [name, setName] = useState('');
  const [reusable, setReusable] = useState(false);
  const [usageLimit, setUsageLimit] = useState('');
  const [expiresIn, setExpiresIn] = useState('7');
  const [ephemeral, setEphemeral] = useState(false);
  const [allowExtraDns, setAllowExtraDns] = useState(false);
  const [result, setResult] = useState<SetupKeyResult | null>(null);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!name.trim() || create.isPending) return;
    setError('');
    try {
      const key = await create.mutateAsync({
        name: name.trim(),
        type: reusable ? 'reusable' : 'one-off',
        expiresInDays: expiresIn.trim() === '' ? 0 : Number(expiresIn),
        usageLimit: reusable ? (usageLimit.trim() === '' ? 0 : Number(usageLimit)) : 1,
        ephemeral,
        autoGroups: isAll ? [] : [group.id],
        allowExtraDnsLabels: allowExtraDns,
      });
      setResult(key);
    } catch (e) { setError((e as Error).message || 'Failed to create the setup key.'); }
  };

  const returnFocus = useReturnFocusToOpener();
  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose(); }}>
      <ModalContent onPointerDownOutside={(e) => e.preventDefault()} onCloseAutoFocus={returnFocus} data-testid="setup-key-modal">
        <ModalHeader
          icon={<KeyRound size={18} />}
          color="netbird"
          title={result ? 'Setup Key Created' : 'Create Setup Key'}
          description={result
            ? 'This key is shown only once - copy it and store it securely.'
            : isAll
              ? 'Register new machines in your network. Every peer is implicitly in the "All" group.'
              : `Peers enrolled with this key auto-join the "${group.name}" group.`}
        />
        <div className="px-8 pb-6 flex flex-col gap-6 min-w-0">
          {result ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3 rounded-md border border-nb-gray-800 bg-nb-gray-920 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm text-nb-gray-100"><KeyRound size={12} /> {result.name || name.trim()}</div>
                  <div className="mt-0.5 break-all font-mono text-[0.8rem] text-nb-gray-300">{result.key}</div>
                </div>
                <CopyKeyButton value={result.key} />
              </div>
              <HelpText margin={false}>Store this key securely - it will not be shown again.</HelpText>
            </div>
          ) : (
            <>
              <FormField label="Name" help="Set an easily identifiable name for your key.">
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., AWS Servers" autoFocus autoComplete="off"
                  onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
              </FormField>

              <FancyToggleSwitch value={reusable} onChange={setReusable}
                label={<span className="flex items-center gap-2"><Repeat size={15} /> Make This Key Reusable</span>} helpText="Use this type to enroll multiple peers." />

              <div className={cn('flex items-end justify-between gap-4', !reusable && 'opacity-50')}>
                <div className="min-w-0">
                  <Label>Usage Limit</Label>
                  <HelpText margin={false}>For example, set to 30 to enroll 30 peers.</HelpText>
                </div>
                <Input type="number" min={1} disabled={!reusable} value={usageLimit} maxWidthClass="max-w-[200px]" aria-label="Usage Limit"
                  onChange={(e) => setUsageLimit(e.target.value)} placeholder={reusable ? 'Unlimited' : '1'} />
              </div>

              <div className="flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <Label>Expires In</Label>
                  <HelpText margin={false}>Days until the key expires. Leave empty for no expiration.</HelpText>
                </div>
                <Input type="number" min={1} value={expiresIn} maxWidthClass="max-w-[200px]" aria-label="Expires In"
                  onChange={(e) => setExpiresIn(e.target.value)} placeholder="Unlimited" />
              </div>

              <FancyToggleSwitch value={ephemeral} onChange={setEphemeral}
                label={<span className="flex items-center gap-2"><PowerOff size={15} /> Ephemeral Peers</span>} helpText="Peers offline for over 10 minutes are removed automatically." />

              <FancyToggleSwitch value={allowExtraDns} onChange={setAllowExtraDns}
                label={<span className="flex items-center gap-2"><Globe size={15} /> Allow Extra DNS Labels</span>} helpText="Enable multiple subdomain labels when enrolling peers." />

              {!isAll && (
                <div className="rounded-md border border-nb-gray-800 px-4 py-3">
                  <Label>Auto-Assigned Group</Label>
                  <div className="mt-1.5">
                    <Badge variant="gray" className="w-fit"><FolderGit2 size={11} /> {group.name}</Badge>
                  </div>
                  <HelpText margin={false} className="mt-2">Peers enrolled with this key are automatically added to this group.</HelpText>
                </div>
              )}

              {error && <Callout variant="error">{error}</Callout>}
            </>
          )}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            {result ? (
              <Button variant="primary" onClick={onClose}>Done</Button>
            ) : (
              <>
                <Button variant="secondary" onClick={onClose}>Cancel</Button>
                <Button variant="primary" onClick={submit} disabled={!name.trim() || create.isPending}>
                  {create.isPending ? <Loader2 size={15} className="animate-spin" /> : <PlusCircle size={15} />}
                  {create.isPending ? 'Creating…' : 'Create Setup Key'}
                </Button>
              </>
            )}
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
