import { useMemo, useState } from 'react';
import { Clock, PlusCircle, RotateCw } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import {
  DurationField, FormField, TargetChipList, TargetSearchField, UserPicker, useUserChoices,
} from '@/components/access/AccessFormParts';
import { addUniqueTarget } from '@/lib/accessManagement';
import { DEFAULT_DURATION, durationPayload, type DurationState } from '@/lib/duration';
import { formatMaybeDate } from '@/lib/logfmt';
import { useCreateGrant, useExtendGrant } from '@/lib/mutations';
import { useAccessProfiles, useGroups, useNetworkDetail, useNetworks, usePeers, useUsers } from '@/lib/queries';
import type { GrantTarget, GrantTargetType, TemporaryAccessGrant, TemporaryAccessGrantInput } from '@/lib/types';

const TARGET_TYPES = [
  { value: 'network', label: 'Whole Network' },
  { value: 'resource', label: 'Resource' },
  { value: 'group', label: 'Group' },
  { value: 'profile', label: 'Access Profile' },
];

function TargetPicker({ targets, onChange }: { targets: GrantTarget[]; onChange: (t: GrantTarget[]) => void }) {
  const networks = useNetworks().data || [];
  const groups = useGroups().data || [];
  const profiles = (useAccessProfiles().data || []).filter((p) => p.shared);
  const [type, setType] = useState<GrantTargetType>('network');
  const [networkId, setNetworkId] = useState('');
  const [sel, setSel] = useState('');
  const detail = useNetworkDetail(type === 'resource' && networkId ? networkId : undefined);
  const resources = detail.data?.resources || [];
  const resourcesFailed = type === 'resource' && !!networkId && (detail.isError || detail.data?.resourcesListed === false);

  const networkOptions = networks.map((n) => ({ value: n.id, label: n.name || n.id }));
  const itemOptions = type === 'network' ? networkOptions
    : type === 'group' ? groups.map((g) => ({ value: g.id, label: g.name }))
      : type === 'profile' ? profiles.map((p) => ({ value: String(p.id), label: p.name }))
        : resources.map((r) => ({
          value: r.id,
          label: r.name || r.address || r.id,
          searchValue: `${r.name || ''} ${r.address || ''}`,
          renderItem: () => (
            <span className="flex flex-col min-w-0 text-left">
              <span className="text-sm text-nb-gray-200 truncate">{r.name || r.address || r.id}</span>
              {r.name && r.address && <span className="text-xs text-nb-gray-400 truncate">{r.address}</span>}
            </span>
          ),
        }));
  const itemPlaceholder = type === 'network' ? 'Select network...'
    : type === 'group' ? (groups.length ? 'Select group...' : 'No groups')
      : type === 'profile' ? (profiles.length ? 'Select access profile...' : 'No shared profiles')
        : !networkId ? 'Pick a network first' : detail.isLoading ? 'Loading...' : resourcesFailed ? "Resources couldn't be loaded" : 'Select resource...';

  const add = () => {
    let t: GrantTarget | null = null;
    if (type === 'network' && sel) t = { type, id: sel, name: networks.find((x) => x.id === sel)?.name || sel };
    else if (type === 'group' && sel) t = { type, id: sel, name: groups.find((x) => x.id === sel)?.name || sel };
    else if (type === 'profile' && sel) {
      const p = profiles.find((x) => String(x.id) === sel);
      t = { type, id: sel, name: p?.name || sel, groupId: p?.groupId };
    } else if (type === 'resource' && sel && networkId) {
      const r = resources.find((x) => x.id === sel);
      t = { type, id: sel, name: r?.name || r?.address || sel, networkId, resourceType: r?.type };
    }
    if (t) onChange(addUniqueTarget(targets, t));
    setSel('');
  };

  return (
    <div className="flex flex-col gap-2.5">
      <TargetSearchField chosen={targets} onPick={(t) => onChange(addUniqueTarget(targets, t))} />
      <div className="flex items-center gap-2 text-[0.68rem] uppercase tracking-wide text-nb-gray-400">
        <span className="h-px flex-1 bg-nb-gray-900" /> Or Pick Manually <span className="h-px flex-1 bg-nb-gray-900" />
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-44">
          <SelectDropdown value={type} onChange={(v) => { setType(v as GrantTargetType); setSel(''); }} options={TARGET_TYPES} />
        </div>
        {type === 'resource' && (
          <div className="w-48">
            <SelectDropdown
              value={networkId}
              onChange={(v) => { setNetworkId(v); setSel(''); }}
              options={networkOptions}
              showSearch
              placeholder="Network..."
              searchPlaceholder="Search networks..."
            />
          </div>
        )}
        <div className="flex-1 min-w-[200px]">
          <SelectDropdown
            value={sel}
            onChange={setSel}
            options={itemOptions}
            showSearch
            disabled={type === 'resource' && (!networkId || resourcesFailed)}
            placeholder={itemPlaceholder}
            searchPlaceholder="Search..."
          />
        </div>
        <Button variant="secondary" onClick={add} disabled={!sel}>
          <PlusCircle size={14} /> Add
        </Button>
      </div>
      {resourcesFailed && <p className="text-[0.8rem] text-red-500">The resources of this network couldn&apos;t be loaded. Try again in a moment.</p>}
      <TargetChipList targets={targets} onRemove={(i) => onChange(targets.filter((_, idx) => idx !== i))} showType />
    </div>
  );
}

export function GrantModal({ onClose }: { onClose: () => void }) {
  const create = useCreateGrant();
  const users = useUserChoices(useUsers().data);
  const peers = usePeers().data;
  const [userId, setUserId] = useState('');
  const [targets, setTargets] = useState<GrantTarget[]>([]);
  const [duration, setDuration] = useState<DurationState>(DEFAULT_DURATION);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const user = users.find((u) => u.id === userId);
  const deviceCount = useMemo(() => {
    const email = (user?.email || '').toLowerCase();
    if (!email) return 0;
    return (peers || []).filter((p) => (p.owner_email || '').toLowerCase() === email).length;
  }, [user, peers]);

  const submit = async () => {
    if (!userId) { setError('Select a user.'); return; }
    if (!targets.length) { setError('Add at least one target.'); return; }
    const dp = durationPayload(duration);
    if (!dp) { setError('Set a valid future expiry.'); return; }
    setError('');
    const payload: TemporaryAccessGrantInput = { userId, userLabel: user?.name, targets, note: note.trim(), ...dp };
    try {
      await create.mutateAsync(payload);
      onClose();
    } catch (e) {
      setError('Failed: ' + (e as Error).message);
    }
  };

  return (
    <Modal open onOpenChange={(open) => { if (!open && !create.isPending) onClose(); }}>
      <ModalContent maxWidthClass="max-w-2xl" data-testid="grant-modal">
        <ModalHeader
          icon={<Clock size={18} />}
          title="Grant Temporary Access"
          description="Applied immediately; automatically revoked when it expires."
          color="netbird"
        />
        <div className="px-8 pb-6 flex flex-col gap-6 min-w-0">
          <FormField label="User">
            <UserPicker users={users} value={userId} onChange={setUserId} />
            {userId !== '' && deviceCount === 0 && (
              <HelpText margin={false} className="mt-2 !text-amber-500">
                This user has no enrolled devices yet - the grant stays inert until they add one (it&apos;s picked up automatically).
              </HelpText>
            )}
          </FormField>
          <FormField label="Targets" help="What the user may reach. Add any mix of whole networks, specific resources, groups, or access profiles.">
            <TargetPicker targets={targets} onChange={setTargets} />
          </FormField>
          <FormField label="Duration">
            <DurationField value={duration} onChange={setDuration} />
          </FormField>
          <FormField label="Note (Optional)">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why / ticket #" />
          </FormField>
          {error && <Callout variant="error" data-testid="grant-error">{error}</Callout>}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            <ModalClose asChild>
              <Button variant="secondary" disabled={create.isPending}>Cancel</Button>
            </ModalClose>
            <Button variant="primary" onClick={() => void submit()} disabled={create.isPending} data-testid="grant-submit">
              {create.isPending ? 'Granting...' : 'Grant Access'}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export function ExtendModal({ grant, onClose }: { grant: TemporaryAccessGrant; onClose: () => void }) {
  const extend = useExtendGrant();
  const [duration, setDuration] = useState<DurationState>(DEFAULT_DURATION);
  const [error, setError] = useState('');

  const submit = async () => {
    const dp = durationPayload(duration);
    if (!dp) { setError('Set a valid future expiry.'); return; }
    setError('');
    try {
      await extend.mutateAsync({ id: grant.id, payload: dp });
      onClose();
    } catch (e) {
      setError('Failed: ' + (e as Error).message);
    }
  };

  return (
    <Modal open onOpenChange={(open) => { if (!open && !extend.isPending) onClose(); }}>
      <ModalContent maxWidthClass="max-w-xl" data-testid="extend-modal">
        <ModalHeader
          icon={<RotateCw size={18} />}
          title="Extend Access"
          description={`${grant.userLabel} - currently expires ${formatMaybeDate(grant.expiresAt)}.`}
          color="netbird"
        />
        <div className="px-8 pb-6 flex flex-col gap-6 min-w-0">
          <FormField label="New Expiry" help="Sets a fresh expiry from now, or an exact time.">
            <DurationField value={duration} onChange={setDuration} />
          </FormField>
          {error && <Callout variant="error" data-testid="extend-error">{error}</Callout>}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            <ModalClose asChild>
              <Button variant="secondary" disabled={extend.isPending}>Cancel</Button>
            </ModalClose>
            <Button variant="primary" onClick={() => void submit()} disabled={extend.isPending} data-testid="extend-submit">
              {extend.isPending ? 'Saving...' : 'Set New Expiry'}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
