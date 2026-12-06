import { useMemo, useState } from 'react';
import { Share2 } from 'lucide-react';
import { Input } from '@nb/components/Input';
import { PeerGroupSelector } from '@nb/components/PeerGroupSelector';
import { PortSelector } from '@nb/components/PortSelector';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { cn } from '@nb/utils/helpers';
import { FormField } from '@/components/access/AccessFormParts';
import { EditorModal, type NamedRef, useIdSelection, useSubmit } from '@/components/forms/EditorModal';
import { PROFILE_PROTOCOLS, takesPorts } from '@/lib/accessProfiles';
import { useSaveAccessProfile } from '@/lib/mutations';
import { useGroups, usePostureChecks } from '@/lib/queries';
import type { AccessProfile } from '@/lib/types';

const PROTOCOL_OPTIONS = PROFILE_PROTOCOLS.map((p) => ({ value: p, label: p.toUpperCase() }));

function TypeCard({ active, disabled, onClick, title, desc }: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  title: string;
  desc: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        'flex-1 min-w-0 text-left rounded-md border px-3 py-2.5 transition-colors',
        active ? 'border-netbird bg-netbird/10 text-nb-gray-100' : 'border-nb-gray-800 text-nb-gray-300 hover:border-nb-gray-700',
        disabled && !active && 'opacity-40',
        disabled ? 'cursor-default' : 'cursor-pointer',
      )}
    >
      <div className="text-sm font-medium">{title}</div>
      <div className="text-xs text-nb-gray-400 mt-0.5 leading-snug">{desc}</div>
    </button>
  );
}

export function ProfileModal({ profile, onClose }: { profile: AccessProfile | null; onClose: () => void }) {
  const save = useSaveAccessProfile();
  const allGroups = useGroups().data;
  const postureList = usePostureChecks().data;
  const isNew = !profile;
  const [name, setName] = useState(profile?.name || '');
  const [shared, setShared] = useState(profile?.shared ?? true);
  const [sources, setSources] = useState<string[]>(profile?.sources.map((s) => s.id) || []);
  const [protocol, setProtocol] = useState(profile?.protocol || 'all');
  const [ports, setPorts] = useState<string[]>(profile?.ports || []);
  const [posture, setPosture] = useState<string[]>(profile?.postureChecks || []);
  const groupRefs = useMemo<NamedRef[]>(() => (allGroups || []).map((g) => ({ id: g.id, name: g.name })), [allGroups]);
  const postureRefs = useMemo<NamedRef[]>(() => (postureList || []).map((pc) => ({ id: pc.id, name: pc.name })), [postureList]);
  const sourcePick = useIdSelection(groupRefs, sources, setSources);
  const posturePick = useIdSelection(postureRefs, posture, setPosture);
  const showPorts = takesPorts(protocol);

  const { error, run } = useSubmit(async () => {
    await save.mutateAsync({
      id: profile?.id,
      payload: {
        name: name.trim(),
        shared,
        sources: shared ? sources : [],
        protocol,
        ports: showPorts ? ports : [],
        postureChecks: shared ? posture : [],
      },
    });
    onClose();
  });

  return (
    <EditorModal
      icon={<Share2 size={18} />}
      title={isNew ? 'Add Access Profile' : 'Edit Access Profile'}
      description={shared ? 'Shared - resources assigned to it inherit one policy.' : 'Direct - a protocol/ports preset for per-resource policies.'}
      busy={save.isPending}
      error={error}
      submitLabel={isNew ? 'Add Profile' : 'Save'}
      submitDisabled={!name.trim()}
      onSubmit={run}
      onClose={onClose}
      testId="access-profile-modal"
    >
      <FormField label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={shared ? 'e.g. Clients - ALL' : 'e.g. Common ports'} maxLength={60} aria-label="Profile name" />
      </FormField>

      <FormField label="Type" help={isNew ? 'Choose upfront - this can’t change later.' : 'Type cannot be changed after creation.'}>
        <div className="flex flex-col sm:flex-row gap-2">
          <TypeCard active={shared} disabled={!isNew} onClick={() => setShared(true)} title="Shared (Group)" desc="One policy, inherited by every assigned resource." />
          <TypeCard active={!shared} disabled={!isNew} onClick={() => setShared(false)} title="Direct (Preset)" desc="Protocol/ports only; applied per-resource, sources from the network." />
        </div>
      </FormField>

      {shared && (
        <FormField label="Source Groups" help="Who is allowed to access resources assigned to this profile.">
          <PeerGroupSelector
            groups={sourcePick.groups}
            values={sourcePick.values}
            onChange={sourcePick.onChange}
            showPeerCounter={false}
            showResourceCounter={false}
            placeholder="Select source groups..."
          />
        </FormField>
      )}

      {shared && postureRefs.length > 0 && (
        <FormField label="Posture Checks (Optional)" help="Peers must satisfy these checks to access the resources. Manage on the Posture Checks page.">
          <PeerGroupSelector
            groups={posturePick.groups}
            values={posturePick.values}
            onChange={posturePick.onChange}
            showPeerCounter={false}
            showResourceCounter={false}
            placeholder="Attach posture checks..."
            placeholderForSearch="Search posture checks..."
          />
        </FormField>
      )}

      <FormField label="Protocol">
        <SelectDropdown value={protocol} onChange={setProtocol} options={PROTOCOL_OPTIONS} />
      </FormField>

      {showPorts && (
        <FormField label="Ports">
          <PortSelector value={ports} onChange={setPorts} />
        </FormField>
      )}
    </EditorModal>
  );
}
