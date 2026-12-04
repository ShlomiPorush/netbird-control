import { useMemo, useState, type ReactNode } from 'react';
import { Eye, Pencil, ShieldCheck, Users } from 'lucide-react';
import InlineLink from '@nb/components/InlineLink';
import { PeerGroupSelector } from '@nb/components/PeerGroupSelector';
import { FormField } from '@/components/access/AccessFormParts';
import { EditorModal, type NamedRef, useIdSelection, useSubmit } from '@/components/forms/EditorModal';
import { OPS_PATHS } from '@/lib/operationsPages';
import { grantsPayload, selectionFrom, withEditGroups, type GrantSelection } from '@/lib/networkAccess';
import { useSaveGrants, useSaveNetworkDefaultProfiles } from '@/lib/mutations';
import { useAccessProfiles, useAdGroups } from '@/lib/queries';
import type { NetworkGrant } from '@/lib/types';

function Label({ icon, children }: { icon: ReactNode; children: string }) {
  return <span className="inline-flex items-center gap-2">{icon}{children}</span>;
}

function GroupPicker({ options, ids, onChange, placeholder }: {
  options: NamedRef[];
  ids: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const pick = useIdSelection(options, ids, onChange);
  return (
    <PeerGroupSelector
      groups={pick.groups}
      values={pick.values}
      onChange={pick.onChange}
      showPeerCounter={false}
      showResourceCounter={false}
      placeholder={placeholder}
    />
  );
}

export function NetworkGrantsModal({ networkId, networkName, currentGrants, currentDefaultProfileIds, onClose }: {
  networkId: string;
  networkName: string;
  currentGrants: NetworkGrant[];
  currentDefaultProfileIds: number[];
  onClose: () => void;
}) {
  const adGroups = useAdGroups().data;
  const profiles = useAccessProfiles().data;
  const saveGrants = useSaveGrants();
  const saveDefaults = useSaveNetworkDefaultProfiles();
  const [sel, setSel] = useState<GrantSelection>(() => selectionFrom(currentGrants));
  const [defaults, setDefaults] = useState<string[]>(() => currentDefaultProfileIds.map(String));
  const groupRefs = useMemo<NamedRef[]>(() => (adGroups || []).map((g) => ({ id: g.id, name: g.name })), [adGroups]);
  const editRefs = useMemo(() => groupRefs.filter((g) => sel.edit.includes(g.id)), [groupRefs, sel.edit]);
  const profileRefs = useMemo<NamedRef[]>(
    () => (profiles || []).filter((p) => p.shared).map((p) => ({ id: String(p.id), name: p.name })),
    [profiles],
  );
  const set = (key: keyof GrantSelection) => (next: string[]) => setSel((s) => ({ ...s, [key]: next }));

  const { error, run } = useSubmit(async () => {
    await saveGrants.mutateAsync({ networkId, grants: grantsPayload(sel) });
    try {
      await saveDefaults.mutateAsync({ networkId, profileIds: defaults.map(Number) });
    } catch (e) {
      throw new Error(`Access was saved, but the default Access Profile wasn't: ${(e as Error).message}`);
    }
    onClose();
  });

  return (
    <EditorModal
      icon={<ShieldCheck size={18} />}
      title={`Manage Access - ${networkName}`}
      description="Choose who may edit or view this network, and which Access Profile new resources get by default."
      busy={saveGrants.isPending || saveDefaults.isPending}
      error={error}
      submitLabel="Save"
      submitDisabled={!adGroups}
      onSubmit={run}
      onClose={onClose}
      testId="network-grants-modal"
    >
      <FormField
        label={<Label icon={<Pencil size={13} />}>Groups That Can Edit</Label>}
        help="Members can add, edit and delete resources, routing peers and policies in this network."
      >
        <GroupPicker options={groupRefs} ids={sel.edit} onChange={(next) => setSel((s) => withEditGroups(s, next))} placeholder="Select AD groups..." />
      </FormField>

      {sel.edit.length > 0 && (
        <FormField
          label={<Label icon={<ShieldCheck size={13} />}>Policy Source Groups</Label>}
          help="Of the edit groups above, only these are automatically added as sources of new policies created in this network. An edit group left out can manage the network without its members getting access from every new policy."
        >
          <GroupPicker options={editRefs} ids={sel.policySources} onChange={set('policySources')} placeholder="Select which edit groups become policy sources..." />
        </FormField>
      )}

      <FormField
        label={<Label icon={<Eye size={13} />}>Groups That Can View (Read-Only)</Label>}
        help="Members can open this network and see everything in it, but can’t make changes. A group set to edit above takes precedence."
      >
        <GroupPicker options={groupRefs} ids={sel.view} onChange={set('view')} placeholder="Select AD groups..." />
      </FormField>

      <FormField
        label={<Label icon={<Users size={13} />}>Grantable Source Groups</Label>}
        help="The network's editors (non-admins) may pick these as policy sources when creating or editing a resource policy - without seeing the full group list, and without these groups gaining any rights on the network itself. Leave empty to keep editors locked to the automatic sources above."
      >
        <GroupPicker options={groupRefs} ids={sel.grantable} onChange={set('grantable')} placeholder="Select AD groups..." />
      </FormField>

      <FormField
        label="Default Access Profile"
        help={profileRefs.length ? 'Pre-selected (and editable) when adding a resource to this network.' : undefined}
      >
        {profileRefs.length ? (
          <GroupPicker options={profileRefs} ids={defaults} onChange={setDefaults} placeholder="Select default profiles..." />
        ) : (
          <p className="text-sm text-nb-gray-400">
            No shared Access Profiles yet - create one in <InlineLink href={OPS_PATHS.profiles}>Access Profiles</InlineLink>.
          </p>
        )}
      </FormField>
    </EditorModal>
  );
}
