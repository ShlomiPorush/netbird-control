import { useMemo, useState } from 'react';
import { Ban } from 'lucide-react';
import { Input } from '@nb/components/Input';
import { PeerGroupSelector } from '@nb/components/PeerGroupSelector';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { FormField } from '@/components/access/AccessFormParts';
import { EditorModal, type NamedRef, useIdSelection, useSubmit } from '@/components/forms/EditorModal';
import {
  ENFORCE_OPTIONS, MAX_PREFIX_OPTIONS, MODE_OPTIONS, SCOPE_OPTIONS, blocklistFormError, blocklistPayload, isIpv4OrCidr,
  type BlocklistForm,
} from '@/lib/blocklistView';
import { useSaveBlocklist } from '@/lib/mutations';
import { useNetworks } from '@/lib/queries';
import type { BlocklistEntry } from '@/lib/types';

export function useNetworkRefs(): NamedRef[] {
  const networks = useNetworks().data;
  return useMemo(() => (networks || []).map((n) => ({ id: n.id, name: n.name || n.id })), [networks]);
}

export function ScopeNetworksField({ scope, options, ids, onChange }: {
  scope: BlocklistForm['scope'];
  options: NamedRef[];
  ids: string[];
  onChange: (next: string[]) => void;
}) {
  const pick = useIdSelection(options, ids, onChange);
  const except = scope === 'except';
  return (
    <FormField
      label={except ? 'Allowed Networks (Exceptions)' : 'Networks'}
      help={except ? 'The block applies everywhere except these networks.' : 'The block applies only to these networks.'}
    >
      <PeerGroupSelector
        groups={pick.groups}
        values={pick.values}
        onChange={pick.onChange}
        showPeerCounter={false}
        showResourceCounter={false}
        placeholder="Select network(s)..."
        placeholderForSearch="Search networks..."
      />
    </FormField>
  );
}

export function BlocklistEntryModal({ entry, onClose }: { entry: BlocklistEntry | null; onClose: () => void }) {
  const save = useSaveBlocklist();
  const netRefs = useNetworkRefs();
  const [form, setForm] = useState<BlocklistForm>(() => ({
    value: entry?.value || '',
    note: entry?.note || '',
    scope: entry?.scope || 'all',
    networks: entry?.networks || [],
    enforce: entry?.enforce || 'none',
    mode: entry?.mode || 'block',
    maxPrefix: entry?.maxPrefix || 24,
  }));
  const set = <K extends keyof BlocklistForm>(key: K) => (v: BlocklistForm[K]) => setForm((f) => ({ ...f, [key]: v }));

  const { error, run } = useSubmit(async () => {
    const invalid = blocklistFormError(form);
    if (invalid) throw new Error(invalid);
    await save.mutateAsync({ id: entry?.id, payload: blocklistPayload(form, entry) });
    onClose();
  });

  const range = isIpv4OrCidr(form.value) ? form.value.trim() : 'this range';

  return (
    <EditorModal
      icon={<Ban size={18} />}
      title={entry ? 'Edit Blocked Address' : 'Block An Address'}
      description="Prevent this address/range from being added as a resource."
      busy={save.isPending}
      error={error}
      submitLabel="Save"
      submitDisabled={false}
      onSubmit={run}
      onClose={onClose}
      testId="blocklist-modal"
    >
      <FormField
        label="Address / Range"
        help="An exact IP/domain, or a CIDR to block a whole range (e.g. 10.0.0.0/8 also blocks 10.1.2.3). Domains also block subdomains."
      >
        <Input value={form.value} onChange={(e) => set('value')(e.target.value)} placeholder="e.g. 10.0.0.0/8 or bad.example.com" aria-label="Address or range" />
      </FormField>

      <FormField label="Mode">
        <SelectDropdown value={form.mode} onChange={(v) => set('mode')(v as BlocklistForm['mode'])} options={MODE_OPTIONS} />
      </FormField>

      {form.mode === 'limit' && (
        <FormField
          label="Max Allowed Prefix"
          help={`Inside ${range}, resources broader than /${form.maxPrefix} are rejected - single hosts and subnets up to /${form.maxPrefix} pass. Stops someone from adding the whole range as one resource.`}
        >
          <SelectDropdown value={String(form.maxPrefix)} onChange={(v) => set('maxPrefix')(Number(v))} options={MAX_PREFIX_OPTIONS} />
        </FormField>
      )}

      <FormField label="Apply To">
        <SelectDropdown value={form.scope} onChange={(v) => set('scope')(v as BlocklistForm['scope'])} options={SCOPE_OPTIONS} />
      </FormField>

      {form.scope !== 'all' && <ScopeNetworksField scope={form.scope} options={netRefs} ids={form.networks} onChange={set('networks')} />}

      <FormField
        label="Existing Resources"
        help="What to do with resources that already exist and match this block. Applied only when you run Enforce On Existing."
      >
        <SelectDropdown value={form.enforce} onChange={(v) => set('enforce')(v as BlocklistForm['enforce'])} options={ENFORCE_OPTIONS} />
      </FormField>

      <FormField label="Note (Optional)">
        <Input value={form.note} onChange={(e) => set('note')(e.target.value)} placeholder="Why is this blocked?" aria-label="Note" />
      </FormField>

      {form.enforce === 'delete' && (
        <p className="text-sm text-red-700 dark:text-red-400">Deleting removes matching resources from NetBird permanently.</p>
      )}
      {form.scope === 'all' && form.enforce === 'none' && (
        <p className="text-sm text-nb-gray-400">This address will be blocked on every network.</p>
      )}
    </EditorModal>
  );
}
