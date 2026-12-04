import { useMemo, useState, type ReactNode, type SetStateAction } from 'react';
import { ShieldCheck, Zap } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Checkbox } from '@nb/components/Checkbox';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { PeerGroupSelector } from '@nb/components/PeerGroupSelector';
import { PortSelector } from '@nb/components/PortSelector';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import type { Group } from '@nb/interfaces/Group';
import { cn } from '@nb/utils/helpers';
import { FormField, TargetChipList, TargetSearchField } from '@/components/access/AccessFormParts';
import { customAccessSpec, hoursToMinutes, minutesToHours } from '@/lib/accessManagement';
import { useNetworks } from '@/lib/queries';
import type { AutoApprovalRule, AutoApprovalTrusted, GrantTarget } from '@/lib/types';

type NamedRef = { id: string; name: string };

const MAX_HINT = 'The requested duration is honored up to this. Blank = as requested (no cap).';

const NETWORK_MODES = [
  { value: 'all', label: 'Any Network' },
  { value: 'allow', label: 'Only These Networks' },
  { value: 'block', label: 'Any Except These Networks' },
];

const ACCESS_MODES = [
  { value: 'auto', label: 'As Currently Exposed (Automatic)' },
  { value: 'custom', label: 'Custom Protocols & Ports' },
];

function asTargets(list: { type: GrantTarget['type']; id: string; name: string }[]): GrantTarget[] {
  return list.map((t) => ({ type: t.type, id: t.id, name: t.name }));
}

function useIdSelection(options: NamedRef[], ids: string[], setIds: (next: string[]) => void) {
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o.name])), [options]);
  const groups = useMemo<Group[]>(() => options.map((o) => ({ id: o.id, name: o.name })), [options]);
  const values = useMemo<Group[]>(() => ids.map((id) => ({ id, name: byId.get(id) || id })), [ids, byId]);
  const onChange = (next: SetStateAction<Group[]>) => {
    const list = typeof next === 'function' ? next(values) : next;
    setIds(list.map((g) => g.id).filter((id): id is string => !!id));
  };
  return { groups, values, onChange };
}

function MaxHoursField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <FormField label="Max Duration (Hours)" help={MAX_HINT}>
      <div className="w-40">
        <Input value={value} onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="No cap" aria-label="Max duration in hours" />
      </div>
    </FormField>
  );
}

function EditorModal({ icon, title, description, busy, error, submitLabel, submitDisabled, onSubmit, onClose, testId, children }: {
  icon: ReactNode;
  title: string;
  description: string;
  busy: boolean;
  error: string;
  submitLabel: string;
  submitDisabled: boolean;
  onSubmit: () => void;
  onClose: () => void;
  testId: string;
  children: ReactNode;
}) {
  return (
    <Modal open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <ModalContent maxWidthClass="max-w-2xl" data-testid={testId}>
        <ModalHeader icon={icon} title={title} description={description} color="netbird" />
        <div className="px-8 pb-6 flex flex-col gap-6 min-w-0">
          {children}
          {error && <Callout variant="error">{error}</Callout>}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            <ModalClose asChild>
              <Button variant="secondary" disabled={busy}>Cancel</Button>
            </ModalClose>
            <Button variant="primary" onClick={onSubmit} disabled={busy || submitDisabled} data-testid={`${testId}-submit`}>
              {busy ? 'Saving...' : submitLabel}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function useSubmit(onSubmit: () => Promise<void>) {
  const [error, setError] = useState('');
  const run = () => {
    setError('');
    onSubmit().catch((e) => setError((e as Error).message || 'Failed to save'));
  };
  return { error, run };
}

export function TrustedModal({ adGroups, busy, initial, onSubmit, onClose }: {
  adGroups: NamedRef[];
  busy: boolean;
  initial?: AutoApprovalTrusted;
  onSubmit: (entry: AutoApprovalTrusted) => Promise<void>;
  onClose: () => void;
}) {
  const [groupIds, setGroupIds] = useState<string[]>(initial?.groupIds || []);
  const [maxHours, setMaxHours] = useState(minutesToHours(initial?.maxMinutes || 0));
  const [blocked, setBlocked] = useState<GrantTarget[]>(asTargets(initial?.excludedTargets || []));
  const [networkMode, setNetworkMode] = useState<'all' | 'allow' | 'block'>(initial?.networkMode || 'all');
  const [netIds, setNetIds] = useState<string[]>((initial?.networks || []).map((n) => n.id));
  const networks = useNetworks().data;
  const netRefs = useMemo<NamedRef[]>(() => (networks || []).map((n) => ({ id: n.id, name: n.name || n.id })), [networks]);
  const groupPick = useIdSelection(adGroups, groupIds, setGroupIds);
  const netPick = useIdSelection(netRefs, netIds, setNetIds);
  const editing = !!initial;

  const { error, run } = useSubmit(() => onSubmit({
    ...(initial?.id ? { id: initial.id } : {}),
    groupIds,
    maxMinutes: hoursToMinutes(maxHours),
    excludedTargets: blocked.map((t) => ({ type: t.type, id: t.id, name: t.name })),
    networkMode: netIds.length ? networkMode : 'all',
    networks: netIds.map((id) => ({ id, name: netRefs.find((n) => n.id === id)?.name || id })),
    enabled: initial ? initial.enabled !== false : true,
  }));

  const scopeHelp = networkMode === 'allow'
    ? 'Auto-approve ONLY networks/resources inside the selected networks - everything else goes to review (profiles and groups too, since they aren’t network-bound).'
    : networkMode === 'block'
      ? 'Auto-approve anywhere EXCEPT the selected networks - the networks themselves and any resource in them go to review.'
      : 'Requests for any network are eligible. Pick a mode to approve or block whole networks (including their resources).';

  return (
    <EditorModal
      icon={<ShieldCheck size={18} />}
      title={editing ? 'Edit Trusted Groups' : 'Add Trusted Groups'}
      description="Members are approved automatically for any request, except the blocked targets."
      busy={busy}
      error={error}
      submitLabel={editing ? 'Save' : 'Add'}
      submitDisabled={!groupIds.length}
      onSubmit={run}
      onClose={onClose}
      testId="trusted-modal"
    >
      <FormField label="Groups">
        <PeerGroupSelector
          groups={groupPick.groups}
          values={groupPick.values}
          onChange={groupPick.onChange}
          showPeerCounter={false}
          showResourceCounter={false}
          placeholder="Select groups..."
        />
      </FormField>
      <FormField label="Blocked Targets (Optional)" help="Critical resources this entry must NOT auto-approve - requests for them go to normal review.">
        <TargetSearchField chosen={blocked} onPick={(t) => setBlocked((p) => [...p, t])} placeholder="Search resources, networks or access profiles…" />
        <TargetChipList targets={blocked} onRemove={(i) => setBlocked((p) => p.filter((_, idx) => idx !== i))} toneOf={() => 'blocked'} />
      </FormField>
      <FormField label="Network Scope" help={scopeHelp}>
        <div className="flex flex-col gap-2">
          <SelectDropdown value={networkMode} onChange={(v) => setNetworkMode(v as 'all' | 'allow' | 'block')} options={NETWORK_MODES} />
          {networkMode !== 'all' && (
            <PeerGroupSelector
              groups={netPick.groups}
              values={netPick.values}
              onChange={netPick.onChange}
              showPeerCounter={false}
              showResourceCounter={false}
              placeholder="Select networks..."
              placeholderForSearch="Search networks..."
            />
          )}
        </div>
      </FormField>
      <MaxHoursField value={maxHours} onChange={setMaxHours} />
    </EditorModal>
  );
}

function ProtocolRow({ label, on, onToggle, ports, onPorts }: {
  label: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  ports: string[];
  onPorts: (ports: string[]) => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <label className="flex items-center gap-2 w-20 shrink-0 pt-3 cursor-pointer text-sm text-nb-gray-200">
        <Checkbox checked={on} onCheckedChange={(v) => onToggle(v === true)} /> {label}
      </label>
      <div className={cn('flex-1 min-w-0', !on && 'opacity-40 pointer-events-none')}>
        <PortSelector value={ports} onChange={onPorts} disabled={!on} />
      </div>
    </div>
  );
}

export function RuleModal({ adGroups, busy, initial, onSubmit, onClose }: {
  adGroups: NamedRef[];
  busy: boolean;
  initial?: AutoApprovalRule;
  onSubmit: (rule: AutoApprovalRule) => Promise<void>;
  onClose: () => void;
}) {
  const [groupIds, setGroupIds] = useState<string[]>(initial?.groupIds || []);
  const [targets, setTargets] = useState<GrantTarget[]>(asTargets(initial?.targets || []));
  const [maxHours, setMaxHours] = useState(minutesToHours(initial?.maxMinutes || 0));
  const acc = initial?.access || null;
  const [accessMode, setAccessMode] = useState<'auto' | 'custom'>(acc ? 'custom' : 'auto');
  const [tcpOn, setTcpOn] = useState(!!(acc && acc.tcp !== undefined));
  const [tcpPorts, setTcpPorts] = useState<string[]>(acc?.tcp || []);
  const [udpOn, setUdpOn] = useState(!!(acc && acc.udp !== undefined));
  const [udpPorts, setUdpPorts] = useState<string[]>(acc?.udp || []);
  const [icmpOn, setIcmpOn] = useState(!!acc?.icmp);
  const groupPick = useIdSelection(adGroups, groupIds, setGroupIds);
  const customEmpty = accessMode === 'custom' && !tcpOn && !udpOn && !icmpOn;
  const editing = !!initial;

  const { error, run } = useSubmit(() => onSubmit({
    ...(initial?.id ? { id: initial.id } : {}),
    targets: targets.map((t) => ({ type: t.type, id: t.id, name: t.name })),
    groupIds,
    maxMinutes: hoursToMinutes(maxHours),
    access: accessMode === 'custom' ? customAccessSpec({ tcpOn, tcpPorts, udpOn, udpPorts, icmpOn }) : null,
    enabled: initial ? initial.enabled !== false : true,
  }));

  return (
    <EditorModal
      icon={<Zap size={18} />}
      title={editing ? 'Edit Self-Service Rule' : 'Add Self-Service Rule'}
      description="Members of the allowed groups get these targets instantly when they request them."
      busy={busy}
      error={error}
      submitLabel={editing ? 'Save' : 'Add Rule'}
      submitDisabled={!targets.length || !groupIds.length || customEmpty}
      onSubmit={run}
      onClose={onClose}
      testId="self-service-modal"
    >
      <FormField label="Allowed Groups" help="Members may get these targets on demand.">
        <PeerGroupSelector
          groups={groupPick.groups}
          values={groupPick.values}
          onChange={groupPick.onChange}
          showPeerCounter={false}
          showResourceCounter={false}
          placeholder="Select groups..."
        />
      </FormField>
      <FormField label="Targets" help="Pick one or more resources, networks or access profiles.">
        <TargetSearchField chosen={targets} onPick={(t) => setTargets((p) => [...p, t])} />
        <TargetChipList targets={targets} onRemove={(i) => setTargets((p) => p.filter((_, idx) => idx !== i))} />
      </FormField>
      <FormField
        label="Granted Access"
        help={accessMode === 'auto'
          ? 'The grant mirrors each target’s existing policy exposure (a resource open only on TCP 1433 stays TCP 1433); a target with no policies gets full access.'
          : 'The grant opens exactly these protocols/ports - behind the scenes each protocol becomes its own policy (NetBird can’t mix TCP/UDP/ICMP in one).'}
      >
        <div className="flex flex-col gap-2.5">
          <SelectDropdown value={accessMode} onChange={(v) => setAccessMode(v as 'auto' | 'custom')} options={ACCESS_MODES} />
          {accessMode === 'custom' && (
            <div className="flex flex-col gap-2.5 rounded-md border border-nb-gray-900 p-3">
              <ProtocolRow label="TCP" on={tcpOn} onToggle={setTcpOn} ports={tcpPorts} onPorts={setTcpPorts} />
              <ProtocolRow label="UDP" on={udpOn} onToggle={setUdpOn} ports={udpPorts} onPorts={setUdpPorts} />
              <label className="flex items-center gap-2 cursor-pointer text-sm text-nb-gray-200">
                <Checkbox checked={icmpOn} onCheckedChange={(v) => setIcmpOn(v === true)} /> ICMP (Ping)
              </label>
              <HelpText margin={false}>
                Leave a protocol’s port list empty to allow all of its ports.{' '}
                {customEmpty && <span className="text-red-500">Enable at least one protocol.</span>}
              </HelpText>
            </div>
          )}
        </div>
      </FormField>
      <MaxHoursField value={maxHours} onChange={setMaxHours} />
    </EditorModal>
  );
}
