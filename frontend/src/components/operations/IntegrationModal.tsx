import { useMemo, useState, type ReactNode } from 'react';
import { FlaskConical, Workflow } from 'lucide-react';
import Button from '@nb/components/Button';
import { Checkbox } from '@nb/components/Checkbox';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { PeerGroupSelector } from '@nb/components/PeerGroupSelector';
import { SegmentedTabs } from '@nb/components/SegmentedTabs';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { FieldWithHint } from '@/components/access/AccessFormParts';
import { EditorModal, type NamedRef, useIdSelection } from '@/components/forms/EditorModal';
import { TestReport } from '@/components/operations/AutomationReports';
import type { ReviewTarget } from '@/components/operations/PortReviewModal';
import { SiteNetworks } from '@/components/operations/PortsFields';
import {
  DEFAULT_INTERVAL, EMPTY_AUTOMATION, automationFormError, automationPayload, intervalMinutes, isPortTest, liveProfileIds, siteNames, sourceSettings,
  splitInterval, toInput, usesSites, type IntervalUnit,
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
  { value: 'text', label: 'Text file (one entry per line)' },
];
const UNIT_OPTIONS = [
  { value: 'm', label: 'Minutes' },
  { value: 'h', label: 'Hours' },
  { value: 'd', label: 'Days' },
];
const REMOVAL_OPTIONS: Record<AutomationKind, { value: string; label: string }[]> = {
  addresses: [
    { value: 'disable', label: 'Disable the resource' },
    { value: 'none', label: 'Add & update only (leave it)' },
    { value: 'delete', label: 'Delete the resource' },
  ],
  ports: [
    { value: 'disable', label: 'Close the port' },
    { value: 'none', label: 'Leave it open' },
  ],
};

type TextSetting = 'itemsPath' | 'nameField' | 'addressField' | 'portField' | 'siteField' | 'descriptionField';
type MappingField = { key: TextSetting; label: string; placeholder: string; hint?: string };
const COMMON_FIELDS: MappingField[] = [
  { key: 'itemsPath', label: 'Items Path', placeholder: 'e.g. data.results', hint: 'Blank if the response is the array.' },
  { key: 'nameField', label: 'Name Field', placeholder: 'e.g. name' },
  { key: 'addressField', label: 'Address Field', placeholder: 'e.g. ip' },
];
const MAPPING_FIELDS: Record<AutomationKind, MappingField[]> = {
  addresses: [...COMMON_FIELDS, { key: 'descriptionField', label: 'Description Field (Optional)', placeholder: 'e.g. notes' }],
  ports: [
    ...COMMON_FIELDS,
    { key: 'portField', label: 'Port Field', placeholder: 'e.g. port', hint: 'A number, or "all" for the whole address.' },
    { key: 'siteField', label: 'Site Field (Optional)', placeholder: 'e.g. site', hint: 'Blank to use one network.' },
  ],
};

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
  const [runEvery, setRunEvery] = useState(() => splitInterval(automation?.intervalMinutes ?? DEFAULT_INTERVAL.addresses));
  const [error, setError] = useState('');
  const [tested, setTested] = useState<{ source: string; result: AutomationTestResult | PortSourceTest } | null>(null);
  const preview = tested?.source === sourceSettings(f) ? tested.result : null;
  const ports = f.kind === 'ports';
  const reviewAfterSave = ports && !automation?.enabled;
  const set = <K extends keyof AutomationInput>(k: K, v: AutomationInput[K]) => setF((p) => ({ ...p, [k]: v }));

  const switchKind = (kind: AutomationKind) => {
    set('kind', kind);
    if (intervalMinutes(runEvery.value, runEvery.unit) === DEFAULT_INTERVAL[f.kind]) setRunEvery(splitInterval(DEFAULT_INTERVAL[kind]));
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
    setTested(null);
    try {
      setTested({ source: sourceSettings(f), result: await test.mutateAsync({ id: automation?.id, payload: payload() }) });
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

  const text = f.sourceFormat === 'text';
  const networkOptions = networkRefs.map((n) => ({ value: n.id, label: n.name }));

  return (
    <EditorModal
      icon={<Workflow size={18} />}
      title={automation ? 'Edit Integration' : 'Add Integration'}
      description="Read a list from an external source and keep NetBird up to date with it."
      busy={save.isPending}
      error={error}
      submitLabel={reviewAfterSave ? 'Save And Preview' : 'Save'}
      submitDisabled={false}
      onSubmit={() => void submit()}
      onClose={onClose}
      testId="integration-modal"
    >
      <Section title="Connection">
        <FieldWithHint label="Name">
          <Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. CMDB hosts" maxLength={60} aria-label="Name" />
        </FieldWithHint>
        <FieldWithHint label="Endpoint URL">
          <Input value={f.endpointUrl} onChange={(e) => set('endpointUrl', e.target.value)} placeholder="https://api.example.com/hosts" aria-label="Endpoint URL" />
        </FieldWithHint>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FieldWithHint label="Auth">
            <SelectDropdown value={f.authType} onChange={(v) => set('authType', v)} options={AUTH_OPTIONS} />
          </FieldWithHint>
          {f.authType === 'header' && (
            <FieldWithHint label="Header Name">
              <Input value={f.authHeader} onChange={(e) => set('authHeader', e.target.value)} placeholder="X-API-Key" aria-label="Header Name" />
            </FieldWithHint>
          )}
          {f.authType !== 'none' && (
            <FieldWithHint label="Secret" hint={automation?.hasSecret ? 'Leave blank to keep current.' : undefined}>
              <Input
                type="password"
                autoComplete="new-password"
                value={f.secret || ''}
                onChange={(e) => set('secret', e.target.value)}
                placeholder={automation?.hasSecret ? '•••••••• (configured)' : 'token / key'}
                aria-label="Secret"
              />
            </FieldWithHint>
          )}
        </div>
      </Section>

      {!automation && (
        <Section title="What To Open">
          <SegmentedTabs value={f.kind} onChange={(v) => switchKind(v as AutomationKind)}>
            <SegmentedTabs.List className="rounded-lg border-b">
              <SegmentedTabs.Trigger value="addresses" data-testid="integration-kind-addresses">Addresses</SegmentedTabs.Trigger>
              <SegmentedTabs.Trigger value="ports" data-testid="integration-kind-ports">Ports</SegmentedTabs.Trigger>
            </SegmentedTabs.List>
          </SegmentedTabs>
        </Section>
      )}

      <Section title="Response Mapping">
        <FieldWithHint label="Source Format">
          <SelectDropdown value={f.sourceFormat} onChange={(v) => set('sourceFormat', v)} options={FORMAT_OPTIONS} />
        </FieldWithHint>
        {text ? (
          <>
            <HelpText margin={false}>
              {ports
                ? <>One <InlineCode>address:port</InlineCode> per line, or <InlineCode>address:all</InlineCode> for the whole address.</>
                : 'One address per line (IP, CIDR or domain).'}
              {' '}Lines starting with <InlineCode>#</InlineCode> are ignored. A name can follow after a space or comma,
              e.g. <InlineCode>{ports ? '10.0.0.5:443 web1' : '10.0.0.5 db1'}</InlineCode>.
            </HelpText>
            <FieldWithHint label="Name Prefix (Optional)" hint="Added before the name, or before the address when there is no name.">
              <Input value={f.namePrefix} onChange={(e) => set('namePrefix', e.target.value)} placeholder="e.g. Client-" maxLength={40} aria-label="Name Prefix" />
            </FieldWithHint>
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {MAPPING_FIELDS[f.kind].map(({ key, label, placeholder, hint }) => (
              <FieldWithHint key={key} label={label} hint={hint}>
                <Input value={f[key]} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} aria-label={label} />
              </FieldWithHint>
            ))}
          </div>
        )}
        <div>
          <Button variant="secondary" size="xs" onClick={() => void runTest()} disabled={test.isPending} data-testid="integration-test">
            <FlaskConical size={14} /> {test.isPending ? 'Testing...' : 'Test'}
          </Button>
        </div>
        {preview && <TestReport result={preview} />}
      </Section>

      <Section title="Target">
        <FieldWithHint label={ports ? 'Network For New Addresses' : 'Network'}>
          {usesSites(f) ? (
            <SiteNetworks
              sites={siteNames(f.siteNetworks, preview && isPortTest(preview) ? preview : null)}
              siteNetworks={f.siteNetworks}
              networkOptions={networkOptions}
              onChange={(next) => set('siteNetworks', next)}
            />
          ) : (
            <SelectDropdown value={f.networkId} onChange={(v) => set('networkId', v)} options={networkOptions} placeholder="Select network..." showSearch />
          )}
        </FieldWithHint>
        <FieldWithHint label={ports ? 'Access Profile' : 'Access Profiles'}>
          {!profileRefs.length ? (
            <HelpText margin={false}>No shared Access Profiles yet - create one in Operations → Access Profiles.</HelpText>
          ) : ports ? (
            <SelectDropdown
              value={f.profileIds.length ? String(f.profileIds[0]) : ''}
              onChange={(id) => set('profileIds', [Number(id)])}
              options={profileRefs.map((p) => ({ value: p.id, label: p.name }))}
              placeholder="Select an Access Profile..."
              showSearch
            />
          ) : (
            <ProfilePicker options={profileRefs} ids={f.profileIds.map(String)} onChange={(ids) => set('profileIds', ids.map(Number))} />
          )}
        </FieldWithHint>
      </Section>

      <Section title="Schedule & Removal">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FieldWithHint label="Run Every" hint="Set 0 for manual-only.">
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
          </FieldWithHint>
          <FieldWithHint label="Wait For Another Sync">
            <Input
              type="number"
              min={1}
              value={f.waitMinutes || ''}
              onChange={(e) => set('waitMinutes', Number(e.target.value))}
              customSuffix="Minutes"
              aria-label="Wait for another sync, in minutes"
            />
          </FieldWithHint>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 sm:items-end gap-4">
          <FieldWithHint label="When An Entry Disappears">
            <SelectDropdown
              value={ports && f.removalMode === 'delete' ? 'disable' : f.removalMode}
              onChange={(v) => set('removalMode', v)}
              options={REMOVAL_OPTIONS[f.kind]}
            />
          </FieldWithHint>
          {f.removalMode !== 'none' && (
            <FieldWithHint label="Stop If More Than This Would Be Removed">
              <Input
                type="number"
                min={1}
                max={100}
                value={f.maxClosePercent || ''}
                onChange={(e) => set('maxClosePercent', Number(e.target.value))}
                customSuffix="%"
                aria-label="Stop if more than this percent would be removed"
              />
            </FieldWithHint>
          )}
        </div>
        {(!ports || automation?.enabled) && (
          <label className="flex items-center gap-2.5 cursor-pointer">
            <Checkbox checked={f.enabled} onCheckedChange={(v) => set('enabled', v === true)} aria-label="Enabled" />
            <span className="text-sm text-nb-gray-200">Enabled (allow scheduled runs)</span>
          </label>
        )}
      </Section>
    </EditorModal>
  );
}
