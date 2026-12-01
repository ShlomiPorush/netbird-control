import { useState } from 'react';
import { FolderGit2, Globe, KeyRound, Loader2, PlusCircle, PowerOff, Repeat } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useCreateSetupKey } from '@/lib/mutations';
import type { SetupKeyResult } from '@/lib/types';
import { Badge, Button, CopyButton, Field, FieldHint, Input, Label, Modal } from '@/components/ui';

function SwitchRow({ checked, onChange, icon, label, hint }: {
  checked: boolean; onChange: (v: boolean) => void; icon: React.ReactNode; label: string; hint: string;
}) {
  return (
    <button type="button" onClick={() => onChange(!checked)}
      className="flex items-center justify-between gap-4 w-full text-left rounded-md border border-nb-gray-200 dark:border-nb-gray-800 px-4 py-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-sm font-medium text-nb-gray-800 dark:text-nb-gray-100">{icon} {label}</div>
        <p className="mt-0.5 text-[0.78rem] text-nb-gray-500">{hint}</p>
      </div>
      <span className={cn('relative h-6 w-11 rounded-full transition-colors shrink-0', checked ? 'bg-netbird' : 'bg-nb-gray-300 dark:bg-nb-gray-700')}>
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
    </button>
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

  return (
    <Modal open onClose={onClose} size="lg" icon={<KeyRound size={18} />}
      title={result ? 'Setup Key Created' : 'Create Setup Key'}
      subtitle={result
        ? 'This key is shown only once - copy it and store it securely.'
        : isAll
          ? 'Register new machines in your network. Every peer is implicitly in the "All" group.'
          : `Peers enrolled with this key auto-join the "${group.name}" group.`}
      footer={
        result ? (
          <Button variant="primary" onClick={onClose}>Done</Button>
        ) : (
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} disabled={!name.trim() || create.isPending}>
              {create.isPending ? <Loader2 size={15} className="animate-spin" /> : <PlusCircle size={15} />}
              {create.isPending ? 'Creating…' : 'Create Setup Key'}
            </Button>
          </div>
        )
      }>
      {result ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-nb-gray-200 dark:border-nb-gray-900 bg-nb-gray-50 dark:bg-nb-gray-930/40 px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm text-nb-gray-800 dark:text-nb-gray-100"><KeyRound size={12} /> {result.name || name.trim()}</div>
              <div className="mt-0.5 break-all font-mono text-[0.8rem] text-nb-gray-600 dark:text-nb-gray-300">{result.key}</div>
            </div>
            <CopyButton value={result.key} className="shrink-0" size={15} title="Copy Setup Key" />
          </div>
          <p className="text-[0.78rem] text-nb-gray-500">Store this key securely - it will not be shown again.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <Field label="Name">
            <FieldHint>Set an easily identifiable name for your key.</FieldHint>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., AWS Servers" autoFocus
              onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
          </Field>

          <SwitchRow checked={reusable} onChange={setReusable} icon={<Repeat size={15} />}
            label="Make This Key Reusable" hint="Use this type to enroll multiple peers." />

          <div className={cn('flex items-end justify-between gap-4', !reusable && 'opacity-50')}>
            <div className="min-w-0">
              <Label>Usage Limit</Label>
              <FieldHint>For example, set to 30 to enroll 30 peers.</FieldHint>
            </div>
            <Input type="number" min={1} disabled={!reusable} value={usageLimit} className="max-w-[200px]"
              onChange={(e) => setUsageLimit(e.target.value)} placeholder={reusable ? 'Unlimited' : '1'} />
          </div>

          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <Label>Expires In</Label>
              <FieldHint>Days until the key expires. Leave empty for no expiration.</FieldHint>
            </div>
            <Input type="number" min={1} value={expiresIn} className="max-w-[200px]"
              onChange={(e) => setExpiresIn(e.target.value)} placeholder="Unlimited" />
          </div>

          <SwitchRow checked={ephemeral} onChange={setEphemeral} icon={<PowerOff size={15} />}
            label="Ephemeral Peers" hint="Peers offline for over 10 minutes are removed automatically." />

          <SwitchRow checked={allowExtraDns} onChange={setAllowExtraDns} icon={<Globe size={15} />}
            label="Allow Extra DNS Labels" hint="Enable multiple subdomain labels when enrolling peers." />

          {!isAll && (
            <div className="rounded-md border border-nb-gray-200 dark:border-nb-gray-800 px-4 py-3">
              <Label>Auto-Assigned Group</Label>
              <div className="mt-1.5"><Badge tone="gray" icon={<FolderGit2 size={11} />}>{group.name}</Badge></div>
              <FieldHint>Peers enrolled with this key are automatically added to this group.</FieldHint>
            </div>
          )}

          {error && <p className="text-sm text-red-500">{error}</p>}
        </div>
      )}
    </Modal>
  );
}
