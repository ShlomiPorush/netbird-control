import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import FancyToggleSwitch from '@nb/components/FancyToggleSwitch';
import HelpText from '@nb/components/HelpText';
import { HelpTooltip } from '@nb/components/HelpTooltip';
import { Input } from '@nb/components/Input';
import { Label } from '@nb/components/Label';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { PeerGroupSelector } from '@nb/components/PeerGroupSelector';
import { PortSelector } from '@nb/components/PortSelector';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@nb/components/Tabs';
import { Textarea } from '@nb/components/Textarea';
import PolicyDirection from '@nb/components/ui/PolicyDirection';
import AccessControlIcon from '@nb/assets/icons/AccessControlIcon';
import type { Group } from '@nb/interfaces/Group';
import { PostureCheckTab } from '@nb/modules/posture-checks/ui/PostureCheckTab';
import { PostureCheckTabTrigger } from '@nb/modules/posture-checks/ui/PostureCheckTabTrigger';
import { AlertCircleIcon, ArrowRightLeft, Check, ClipboardPaste, Copy, FolderDown, FolderInput, Layers3, PlusCircle, Power, Share2, Shield, Text, X } from 'lucide-react';
import { type SetStateAction, useMemo, useState } from 'react';
import { isEditorProtocol, portsApply, storedPorts } from '@/components/policies/policyRules';
import { readPolicyClipboard, writePolicyClipboard } from '@/lib/policyClipboard';
import { usePostureChecks } from '@/lib/queries';
import type { AccessProfile, PolicyInput, PolicySourceView } from '@/lib/types';
import { applyPastedPolicy, type PolicyNaming, startingSources, stagedPolicyComplete, suggestedPolicyName } from './stagedPolicies';

type Props = {
  open: boolean;
  onClose: () => void;
  isNew: boolean;
  initial: PolicyInput;
  sources: PolicySourceView;
  naming: PolicyNaming;
  presets: AccessProfile[];
  note?: string;
  onSave: (policy: PolicyInput) => void;
};

type ClipState = 'idle' | 'copied' | 'pasted' | 'fail';

const ProtocolIcon = ({ size = 15 }: { size?: number }) => <Share2 size={size} className={'text-nb-gray-300'} />;

const PROTOCOL_OPTIONS = [
  { value: 'all', label: 'ALL', icon: ProtocolIcon },
  { value: 'tcp', label: 'TCP', icon: ProtocolIcon },
  { value: 'udp', label: 'UDP', icon: ProtocolIcon },
  { value: 'icmp', label: 'ICMP', icon: ProtocolIcon },
];

export function StagedPolicyModal({ open, onClose, ...props }: Readonly<Props>) {
  return (
    <Modal open={open} onOpenChange={(next) => !next && onClose()}>
      {open && <StagedPolicyContent {...props} />}
    </Modal>
  );
}

function StagedPolicyContent({ isNew, initial, sources: view, naming, presets, note, onSave }: Omit<Props, 'open' | 'onClose'>) {
  const [form, setForm] = useState<PolicyInput>(() => ({
    ...initial,
    sources: startingSources(view, initial.sources),
    ports: storedPorts(initial.ports),
  }));
  const [tab, setTab] = useState('policy');
  const [error, setError] = useState('');
  const [clip, setClip] = useState<ClipState>('idle');
  const postureQuery = usePostureChecks();
  const postureChecks = useMemo(() => postureQuery.data || [], [postureQuery.data]);

  const update = <K extends keyof PolicyInput>(key: K, value: PolicyInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const groupsById = useMemo(() => new Map(view.groups.map((g) => [g.id, g])), [view.groups]);
  const toGroups = (ids: string[]): Group[] => ids.map((id) => ({ id, name: groupsById.get(id)?.name || id }));
  const groupOptions = useMemo<Group[]>(() => view.groups.map((g) => ({ id: g.id, name: g.name })), [view.groups]);

  const setSources = (next: SetStateAction<Group[]>) =>
    setForm((current) => {
      const value = typeof next === 'function' ? next(toGroups(current.sources)) : next;
      return { ...current, sources: value.map((g) => g.id).filter(Boolean) as string[] };
    });

  const changeProtocol = (protocol: string) =>
    setForm((current) => ({
      ...current,
      protocol,
      name: isNew && current.name === suggestedPolicyName(naming, current.protocol) ? suggestedPolicyName(naming, protocol) : current.name,
    }));

  const applyPreset = (id: string) => {
    const preset = presets.find((p) => String(p.id) === id);
    if (!preset) return;
    changeProtocol(preset.protocol || 'all');
    update('ports', storedPorts(preset.ports));
  };

  const continueAllowed = form.sources.length > 0;
  const submitAllowed = stagedPolicyComplete(form);
  const portDisabled = !portsApply(form.protocol);

  const flash = (state: Exclude<ClipState, 'idle'>) => {
    setClip(state);
    window.setTimeout(() => setClip('idle'), 1500);
  };

  const copyPolicy = async () => {
    try {
      await writePolicyClipboard({
        name: (form.name || '').trim(),
        description: (form.description || '').trim(),
        enabled: form.enabled !== false,
        sources: form.sources,
        destinations: [],
        protocol: form.protocol,
        ports: form.ports,
        bidirectional: !!form.bidirectional,
        postureChecks: form.postureChecks || [],
      });
      flash('copied');
    } catch {
      flash('fail');
    }
  };

  const pastePolicy = async () => {
    const pasted = await readPolicyClipboard();
    if (!pasted) {
      flash('fail');
      return;
    }
    const result = applyPastedPolicy(pasted, form, view, (id) => postureChecks.some((c) => c.id === id));
    if ('error' in result) {
      setError(result.error);
      flash('fail');
      return;
    }
    setError('');
    setForm(result.policy);
    flash('pasted');
  };

  const submit = () => {
    if (!submitAllowed) {
      setError('A name, at least one source and one destination are required.');
      return;
    }
    onSave({
      ...(form.id ? { id: form.id } : {}),
      sources: form.sources.slice(),
      protocol: form.protocol,
      ports: portDisabled ? [] : form.ports.slice(),
      name: (form.name || '').trim(),
      description: (form.description || '').trim(),
      enabled: form.enabled !== false,
      bidirectional: !!form.bidirectional,
      postureChecks: (form.postureChecks || []).slice(),
    });
  };

  const protocolOptions = isEditorProtocol(form.protocol)
    ? PROTOCOL_OPTIONS
    : [...PROTOCOL_OPTIONS, { value: form.protocol, label: form.protocol.toUpperCase(), icon: ProtocolIcon, disabled: true }];

  const fixedSources = toGroups(form.sources);

  return (
    <ModalContent maxWidthClass={'max-w-3xl'}>
      <ModalHeader
        icon={<AccessControlIcon className={'fill-current'} />}
        title={isNew ? 'Create New Access Control Policy' : 'Update Access Control Policy'}
        description={`Restricts access to the resource "${naming.resourceName || 'This resource'}". Saved together with the resource.`}
        color={'netbird'}
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList justify={'start'} className={'px-8'}>
          <TabsTrigger value={'policy'}>
            <ArrowRightLeft size={16} />
            Policy
          </TabsTrigger>
          <PostureCheckTabTrigger disabled={!continueAllowed} />
          <TabsTrigger value={'general'} disabled={!continueAllowed}>
            <Text size={16} className={'text-nb-gray-500 group-data-[state=active]/trigger:text-netbird transition-all'} />
            Name & Description
          </TabsTrigger>
        </TabsList>

        <TabsContent value={'policy'} className={'pb-8'}>
          <div className={'px-8 flex-col flex gap-6'}>
            {note && (
              <Callout variant={'warning'} icon={<AlertCircleIcon size={14} className={'shrink-0 relative top-[3px]'} />}>
                {note}
              </Callout>
            )}

            <div className={'flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-10'}>
              <div className={'w-full'}>
                <Label>Protocol</Label>
                <HelpText className={'max-w-sm'}>
                  Allow only specified network protocols. To change traffic direction and ports, select{' '}
                  <b className={'text-nb-gray-100 dark:text-white'}>TCP</b> or{' '}
                  <b className={'text-nb-gray-100 dark:text-white'}>UDP</b> protocol.
                </HelpText>
              </div>
              <div className={'w-full sm:w-[280px] shrink-0'}>
                <SelectDropdown value={form.protocol} onChange={changeProtocol} options={protocolOptions} showSearch={false} popoverWidth={'auto'} />
              </div>
            </div>

            <div className={'flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-10'}>
              <div className={'w-full'}>
                <Label>Access Profile (Preset)</Label>
                <HelpText className={'max-w-sm'}>
                  Apply a Direct profile&apos;s protocol/ports. Manage profiles in Operations → Access Profiles.
                </HelpText>
              </div>
              <div className={'w-full sm:w-[280px] shrink-0'}>
                <SelectDropdown
                  value={''}
                  onChange={applyPreset}
                  options={presets.map((p) => ({ value: String(p.id), label: p.name }))}
                  placeholder={presets.length ? 'Custom' : 'No Direct profiles yet'}
                  disabled={!presets.length}
                  showSearch={presets.length > 8}
                  popoverWidth={'auto'}
                />
              </div>
            </div>

            <div className={'flex flex-col md:flex-row gap-4 md:gap-6 md:items-center'}>
              <div className={'w-full self-start min-w-0'}>
                <Label className={'mb-2'}>
                  <FolderDown size={15} />
                  Source
                  <HelpTooltip content={<>Typically a group of user devices (e.g., Developers, Marketing) that will access the destination.</>} />
                </Label>
                {view.canChoose ? (
                  <>
                    <PeerGroupSelector
                      data-testid={'source-group-selector'}
                      popoverWidth={'auto'}
                      placeholder={'Select source(s)...'}
                      showResourceCounter={false}
                      showPeerCounter={false}
                      groups={groupOptions}
                      values={toGroups(form.sources)}
                      onChange={setSources}
                    />
                    {isNew && view.defaultIds.length === 0 && form.sources.length === 0 && (
                      <HelpText className={'mt-2 mb-0'}>
                        No default source groups for this network - set them under the network&apos;s Network Access (edit grants are used as policy sources).
                      </HelpText>
                    )}
                  </>
                ) : (
                  <>
                    <div
                      className={'min-h-[48px] w-full flex items-center flex-wrap gap-2 rounded-md border border-neutral-200 dark:border-nb-gray-700 bg-white dark:bg-nb-gray-900/40 py-2 px-3'}
                      data-testid={'fixed-sources'}
                    >
                      {fixedSources.length ? (
                        fixedSources.map((g) => (
                          <Badge key={g.id} variant={'gray'} className={'max-w-full'}>
                            <span className={'truncate'}>{g.name}</span>
                          </Badge>
                        ))
                      ) : (
                        <span className={'text-sm text-nb-gray-400'}>No groups configured in Network Access</span>
                      )}
                    </div>
                    <HelpText className={'mt-2 mb-0'}>Source groups are pulled automatically from this network&apos;s access groups.</HelpText>
                  </>
                )}
              </div>
              <PolicyDirection
                className={'self-center md:mt-[23px] mt-0'}
                value={form.bidirectional ? 'bi' : 'in'}
                onChange={(direction) => update('bidirectional', direction === 'bi')}
              />
              <div className={'w-full self-start min-w-0'}>
                <Label className={'mb-2'}>
                  <FolderInput size={15} />
                  Destination
                </Label>
                <div
                  className={'min-h-[48px] w-full flex items-center flex-wrap gap-2 rounded-md border border-neutral-200 dark:border-nb-gray-700 bg-white dark:bg-nb-gray-900/40 py-2 px-3'}
                  data-testid={'destination-resources'}
                >
                  <Badge variant={'gray'} className={'gap-1.5 max-w-full'}>
                    <Layers3 size={12} className={'shrink-0'} />
                    <span className={'truncate'}>{naming.resourceName || 'This resource'}</span>
                  </Badge>
                </div>
                <HelpText className={'mt-2 mb-0'}>This policy targets a specific resource, not groups.</HelpText>
              </div>
            </div>

            <div className={portDisabled ? 'mb-2 mt-2 opacity-30 pointer-events-none' : 'mb-2 mt-2'}>
              <div>
                <Label className={'flex items-center gap-2'}>
                  <Shield size={14} />
                  Ports
                </Label>
                <HelpText>Allow network traffic and access only to specified ports. Select ports or port ranges between 1 and 65535.</HelpText>
              </div>
              <PortSelector showAll={true} value={form.ports} onChange={(ports) => update('ports', ports)} disabled={portDisabled} />
            </div>

            <FancyToggleSwitch
              value={form.enabled !== false}
              onChange={(enabled) => update('enabled', enabled)}
              label={
                <>
                  <Power size={15} />
                  Enable Policy
                </>
              }
              helpText={'Use this switch to enable or disable the policy.'}
            />
          </div>
        </TabsContent>
        <PostureCheckTab
          checks={postureChecks}
          isLoading={postureQuery.isPending}
          loadError={postureQuery.isError ? postureQuery.error.message : undefined}
          onRefresh={() => void postureQuery.refetch()}
          attachedIds={form.postureChecks || []}
          setAttachedIds={(ids) => update('postureChecks', ids)}
        />
        <TabsContent value={'general'} className={'px-8 pb-6'}>
          <div className={'flex flex-col gap-6'}>
            <div>
              <Label>Name of the Rule</Label>
              <HelpText>Set an easily identifiable name for your policy.</HelpText>
              <Input
                autoFocus={true}
                value={form.name || ''}
                data-testid={'policy-name'}
                onChange={(e) => update('name', e.target.value)}
                placeholder={'e.g., Devs to Servers'}
              />
            </div>
            <div>
              <Label>Description (optional)</Label>
              <HelpText>Write a short description to add more context to this policy.</HelpText>
              <Textarea
                value={form.description || ''}
                data-testid={'policy-description'}
                onChange={(e) => update('description', e.target.value)}
                placeholder={'e.g., Devs are allowed to access servers.'}
                rows={3}
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {error && (
        <div className={'px-8 pb-6'}>
          <Callout variant={'error'} data-testid={'policy-save-error'}>
            {error}
          </Callout>
        </div>
      )}

      <ModalFooter className={'items-center gap-3'}>
        <div className={'w-full flex items-center gap-2'}>
          <Button variant={'secondary'} size={'xs'} onClick={() => void copyPolicy()} title={"Copy this policy's full configuration"}>
            {clip === 'copied' ? <Check size={14} className={'text-green-500'} /> : <Copy size={14} />}
            Copy
          </Button>
          <Button variant={'secondary'} size={'xs'} onClick={() => void pastePolicy()} title={'Paste a copied policy configuration'}>
            {clip === 'pasted' ? (
              <Check size={14} className={'text-green-500'} />
            ) : clip === 'fail' ? (
              <X size={14} className={'text-red-500'} />
            ) : (
              <ClipboardPaste size={14} />
            )}
            Paste
          </Button>
        </div>
        <div className={'flex gap-3 w-full justify-end'}>
          {isNew ? (
            <>
              {tab === 'policy' && (
                <>
                  <ModalClose asChild={true}>
                    <Button variant={'secondary'}>Cancel</Button>
                  </ModalClose>
                  <Button variant={'primary'} onClick={() => setTab('posture_checks')} disabled={!continueAllowed} data-testid={'policy-continue'}>
                    Continue
                  </Button>
                </>
              )}
              {tab === 'posture_checks' && (
                <>
                  <Button variant={'secondary'} onClick={() => setTab('policy')}>
                    Back
                  </Button>
                  <Button variant={'primary'} onClick={() => setTab('general')} disabled={!continueAllowed} data-testid={'policy-continue'}>
                    Continue
                  </Button>
                </>
              )}
              {tab === 'general' && (
                <>
                  <Button variant={'secondary'} onClick={() => setTab('posture_checks')}>
                    Back
                  </Button>
                  <Button variant={'primary'} disabled={!submitAllowed} onClick={submit} data-testid={'submit-policy'}>
                    <PlusCircle size={16} />
                    Add Policy
                  </Button>
                </>
              )}
            </>
          ) : (
            <>
              <ModalClose asChild={true}>
                <Button variant={'secondary'}>Cancel</Button>
              </ModalClose>
              <Button variant={'primary'} disabled={!submitAllowed} onClick={submit} data-testid={'submit-policy'}>
                Save Changes
              </Button>
            </>
          )}
        </div>
      </ModalFooter>
    </ModalContent>
  );
}
