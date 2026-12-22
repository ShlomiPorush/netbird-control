import { useMemo, useState, type ReactNode } from 'react';
import { FlaskConical, Workflow } from 'lucide-react';
import Button from '@nb/components/Button';
import { Checkbox } from '@nb/components/Checkbox';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { PeerGroupSelector } from '@nb/components/PeerGroupSelector';
import { SegmentedTabs } from '@nb/components/SegmentedTabs';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { FormField } from '@/components/access/AccessFormParts';
import { EditorModal, type NamedRef, useIdSelection } from '@/components/forms/EditorModal';
import { TestReport } from '@/components/operations/AutomationReports';
import type { ReviewTarget } from '@/components/operations/PortReviewModal';
import { PortsAccessFields } from '@/components/operations/PortsFields';
import {
  EMPTY_AUTOMATION, automationFormError, automationPayload, isPortTest, liveProfileIds, siteNames, splitInterval, toInput, type IntervalUnit,
} from '@/lib/automationView';
import { useSaveAutomation, useTestAutomation } from '@/lib/mutations';
import { useAccessProfiles, useNetworks } from '@/lib/queries';
import type { Automation, AutomationInput, AutomationKind, AutomationTestResult, PortSourceTest } from '@/lib/types';

const AUTH_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'bearer', label: 'Bearer token' },
  { value: 'header', label: 'Custom header' },
];
const FORMAT_OPTIONS = [
  { value: 'json', label: 'JSON (array of objects)' },
  { value: 'text', label: 'Text file (one IP per line)' },
];
const UNIT_OPTIONS = [
  { value: 'm', label: 'Minutes' },
  { value: 'h', label: 'Hours' },
  { value: 'd', label: 'Days' },
];
const REMOVAL_OPTIONS = [
  { value: 'disable', label: 'Disable the resource' },
  { value: 'none', label: 'Add & update only (leave it)' },
  { value: 'delete', label: 'Delete the resource' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <div className="text-xs uppercase tracking-wider text-nb-gray-400 font-medium">{title}</div>
      {children}
    </div>
  );
}

function InlineCode({ children }: { children: ReactNode }) {
  return <code className="px-1 rounded-sm bg-nb-gray-900 text-nb-gray-200">{children}</code>;
}

function ProfilePicker({ options, ids, onChange }: { options: NamedRef[]; ids: string[]; onChange: (next: string[]) => void }) {
  const pick = useIdSelection(options, ids, onChange);
  return (
    <PeerGroupSelector
      groups={pick.groups}
      values={pick.values}
      onChange={pick.onChange}
      showPeerCounter={false}
      showResourceCounter={false}
      placeholder="Select profile(s)..."
    />
  );
}

export function IntegrationModal({ automation, onReview, onClose }: {
  automation: Automation | null;
  onReview: (target: ReviewTarget) => void;
  onClose: () => void;
}) {
  const save = useSaveAutomation();
  const test = useTestAutomation();
  const networks = useNetworks().data;
  const profilesQ = useAccessProfiles();
  const [f, setF] = useState<AutomationInput>(() => (automation ? toInput(automation) : EMPTY_AUTOMATION));
  const [runEvery, setRunEvery] = useState(() => splitInterval(automation?.intervalMinutes ?? 60));
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<AutomationTestResult | PortSourceTest | null>(null);
  const ports = f.kind === 'ports';
  const reviewAfterSave = ports && !automation?.enabled;
  const set = <K extends keyof AutomationInput>(k: K, v: AutomationInput[K]) => setF((p) => ({ ...p, [k]: v }));

  const switchKind = (kind: AutomationKind) => {
    setF({ ...EMPTY_AUTOMATION, kind, name: f.name, endpointUrl: f.endpointUrl, authType: f.authType, authHeader: f.authHeader, secret: f.secret });
    setRunEvery(splitInterval(kind === 'ports' ? 15 : 60));
    setPreview(null);
    setError('');
  };

  const networkRefs = useMemo<NamedRef[]>(() => (networks || []).map((n) => ({ id: n.id, name: n.name || n.id })), [networks]);
  const profileRefs = useMemo<NamedRef[]>(
    () => (profilesQ.data || []).filter((p) => p.shared).map((p) => ({ id: String(p.id), name: p.name })),
    [profilesQ.data],
  );
  const currentProfiles = profilesQ.isSuccess && !profilesQ.isFetching ? profilesQ.data : null;
  const payload = () => automationPayload(f, liveProfileIds(f.profileIds, currentProfiles), runEvery.value, runEvery.unit);

  const runTest = async () => {
    setError('');
    setPreview(null);
    try {
      setPreview(await test.mutateAsync({ id: automation?.id, payload: payload() }));
    } catch (e) {
      setError('Test failed: ' + (e as Error).message);
    }
  };

  const submit = async () => {
    const invalid = automationFormError(f);
    setError(invalid);
    if (invalid) return;
    try {
      const saved = await save.mutateAsync({ id: automation?.id, payload: payload() });
      const id = automation?.id ?? saved.id;
      if (reviewAfterSave && id) onReview({ id, name: f.name.trim(), enabled: false, lastRunAt: automation?.lastRunAt ?? null });
      else onClose();
    } catch (e) {
      setError('Failed: ' + (e as Error).message);
    }
  };

  const nameHint = `The resource name becomes prefix + address${f.namePrefix ? `, e.g. "${f.namePrefix}10.0.0.5"` : ' (e.g. "Client-10.0.0.5")'}.`;

  const testBlock = (
    <>
      <div>
        <Button variant="secondary" size="xs" onClick={() => void runTest()} disabled={test.isPending} data-testid="integration-test">
          <FlaskConical size={14} /> {test.isPending ? 'Testing...' : 'Test'}
        </Button>
      </div>
      {preview && <TestReport result={preview} />}
    </>
  );
  const runEveryField = (
    <FormField label="Run Every" help="Set 0 for manual-only.">
      <div className="flex gap-2">
        <Input
          type="number"
          min={0}
          value={runEvery.value}
          onChange={(e) => setRunEvery((iv) => ({ ...iv, value: parseInt(e.target.value, 10) || 0 }))}
          maxWidthClass="w-24"
          aria-label="Run every"
        />
        <div className="grow">
          <SelectDropdown value={runEvery.unit} onChange={(v) => setRunEvery((iv) => ({ ...iv, unit: v as IntervalUnit }))} options={UNIT_OPTIONS} />
        </div>
      </div>
    </FormField>
  );

  return (
    <EditorModal
      icon={<Workflow size={18} />}
      title={automation ? 'Edit Integration' : 'Add Integration'}
      description={ports ? 'Open ports for people from an external list.' : 'Poll an external JSON API and provision resources into a network.'}
      busy={save.isPending}
      error={error}
      submitLabel={reviewAfterSave ? 'Save And Preview' : 'Save'}
      submitDisabled={false}
      onSubmit={() => void submit()}
      onClose={onClose}
      testId="integration-modal"
    >
      {!automation && (
        <Section title="Type">
          <SegmentedTabs value={f.kind} onChange={(v) => switchKind(v as AutomationKind)}>
            <SegmentedTabs.List className="rounded-lg border-b">
              <SegmentedTabs.Trigger value="addresses" data-testid="integration-kind-addresses">Addresses</SegmentedTabs.Trigger>
              <SegmentedTabs.Trigger value="ports" data-testid="integration-kind-ports">Ports</SegmentedTabs.Trigger>
            </SegmentedTabs.List>
          </SegmentedTabs>
          <HelpText margin={false}>
            {ports
              ? 'Opens only the ports on the list, also on addresses that several servers share.'
              : 'Adds the addresses on the list to a network as resources.'}
          </HelpText>
        </Section>
      )}

      <Section title="Connection">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Name">
            <Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. CMDB hosts" maxLength={60} aria-label="Name" />
          </FormField>
          {(!ports || automation?.enabled) && (
            <label className="flex items-center gap-2.5 self-end pb-3 cursor-pointer">
              <Checkbox checked={f.enabled} onCheckedChange={(v) => set('enabled', v === true)} aria-label="Enabled" />
              <span className="text-sm text-nb-gray-200">Enabled (allow scheduled runs)</span>
            </label>
          )}
        </div>
        <FormField label="Endpoint URL" help={ports ? 'A GET endpoint returning the list of servers and their ports.' : 'A GET endpoint returning JSON.'}>
          <Input value={f.endpointUrl} onChange={(e) => set('endpointUrl', e.target.value)} placeholder="https://api.example.com/hosts" aria-label="Endpoint URL" />
        </FormField>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField label="Auth">
            <SelectDropdown value={f.authType} onChange={(v) => set('authType', v)} options={AUTH_OPTIONS} />
          </FormField>
          {f.authType === 'header' && (
            <FormField label="Header Name">
              <Input value={f.authHeader} onChange={(e) => set('authHeader', e.target.value)} placeholder="X-API-Key" aria-label="Header Name" />
            </FormField>
          )}
          {f.authType !== 'none' && (
            <FormField label="Secret" help={automation?.hasSecret ? 'Leave blank to keep current.' : undefined}>
              <Input
                type="password"
                autoComplete="new-password"
                value={f.secret || ''}
                onChange={(e) => set('secret', e.target.value)}
                placeholder={automation?.hasSecret ? '•••••••• (configured)' : 'token / key'}
                aria-label="Secret"
              />
            </FormField>
          )}
        </div>
        {ports && testBlock}
      </Section>

      {ports ? (
        <>
          <Section title="Access">
            <PortsAccessFields
              profiles={profileRefs}
              profileId={f.profileIds.length ? String(f.profileIds[0]) : ''}
              onProfile={(id) => set('profileIds', [Number(id)])}
              sites={siteNames(f.siteNetworks, preview && isPortTest(preview) ? preview : null)}
              siteNetworks={f.siteNetworks}
              networks={networkRefs}
              onSiteNetworks={(next) => set('siteNetworks', next)}
            />
          </Section>
          <Section title="Schedule & Safety">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {runEveryField}
              <FormField label="Stop If More Than This Would Close" help="Percent of the open ports. Protects against a broken list.">
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={f.maxClosePercent || ''}
                  onChange={(e) => set('maxClosePercent', parseInt(e.target.value, 10) || 0)}
                  customSuffix="%"
                  maxWidthClass="w-32"
                  aria-label="Stop if more than this percent would close"
                />
              </FormField>
            </div>
          </Section>
        </>
      ) : (
        <>
          <Section title="Response Mapping">
            <FormField label="Source Format" help="How the endpoint returns the addresses.">
              <SelectDropdown value={f.sourceFormat} onChange={(v) => set('sourceFormat', v)} options={FORMAT_OPTIONS} />
            </FormField>
            {f.sourceFormat === 'text' ? (
              <>
                <HelpText>
                  Each non-empty line is one address (IP, CIDR or domain). Lines starting with <InlineCode>#</InlineCode> are ignored.
                  Optionally add a name after a space or comma, e.g. <InlineCode>10.0.0.5 db1</InlineCode>.
                </HelpText>
                <FormField label="Name Prefix (Optional)" help={nameHint}>
                  <Input value={f.namePrefix} onChange={(e) => set('namePrefix', e.target.value)} placeholder="e.g. Client-" maxLength={40} aria-label="Name Prefix" />
                </FormField>
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Items Path" help="Dot-path to the array; blank = response is the array.">
                  <Input value={f.itemsPath} onChange={(e) => set('itemsPath', e.target.value)} placeholder="e.g. data.results" aria-label="Items Path" />
                </FormField>
                <FormField label="Address Field *" help="IP / CIDR / domain.">
                  <Input value={f.addressField} onChange={(e) => set('addressField', e.target.value)} placeholder="e.g. ip" aria-label="Address Field" />
                </FormField>
                <FormField label="Name Field" help="Falls back to the address.">
                  <Input value={f.nameField} onChange={(e) => set('nameField', e.target.value)} placeholder="e.g. hostname" aria-label="Name Field" />
                </FormField>
                <FormField label="Description Field">
                  <Input value={f.descriptionField} onChange={(e) => set('descriptionField', e.target.value)} placeholder="optional" aria-label="Description Field" />
                </FormField>
                <FormField label="Key Field" help="Stable id for dedupe; falls back to the address.">
                  <Input value={f.keyField} onChange={(e) => set('keyField', e.target.value)} placeholder="e.g. id" aria-label="Key Field" />
                </FormField>
              </div>
            )}
            {testBlock}
          </Section>

          <Section title="Target">
            <FormField label="Network">
              <SelectDropdown
                value={f.networkId}
                onChange={(v) => set('networkId', v)}
                options={networkRefs.map((n) => ({ value: n.id, label: n.name }))}
                placeholder="Select network..."
                showSearch
              />
            </FormField>
            <FormField
              label="Access Profiles"
              help="Resources this integration creates or adopts join these shared profiles' groups and inherit their policy - reconciled on every sync."
            >
              {profileRefs.length ? (
                <ProfilePicker options={profileRefs} ids={f.profileIds.map(String)} onChange={(ids) => set('profileIds', ids.map(Number))} />
              ) : (
                <HelpText>No shared Access Profiles yet - create one in Operations → Access Profiles.</HelpText>
              )}
            </FormField>
          </Section>

          <Section title="Schedule & Removal">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {runEveryField}
              <FormField label="When A Source Entry Disappears" help="Applies to managed resources (created or adopted by this integration).">
                <SelectDropdown value={f.removalMode} onChange={(v) => set('removalMode', v)} options={REMOVAL_OPTIONS} />
              </FormField>
            </div>
            <FormField
              label="Safety: Minimum Items"
              help="If the source returns fewer than this many items, skip removing/disabling resources - protects against a broken or empty API wiping the inventory. 0 = only skip when the source returns nothing."
            >
              <Input
                type="number"
                min={0}
                value={f.minItems}
                onChange={(e) => set('minItems', parseInt(e.target.value, 10) || 0)}
                maxWidthClass="w-32"
                aria-label="Minimum items"
              />
            </FormField>
          </Section>
        </>
      )}
    </EditorModal>
  );
}
