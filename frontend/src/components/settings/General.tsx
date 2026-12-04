import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import Button from '@nb/components/Button';
import { Input } from '@nb/components/Input';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { FormField } from '@/components/access/AccessFormParts';
import { formatTimeWith, DATE_FORMATS } from '@/lib/logfmt';
import { useAppConfig, useProxyDomains } from '@/lib/queries';
import { useSaveAppConfig } from '@/lib/mutations';
import { generalDirty, generalForm, generalPayload, insertToken, sharedTemplatePreview, templatePreview } from '@/lib/settingsView';
import type { AppConfig } from '@/lib/types';
import { CheckRow, Feedback, Intro, SettingsLoading, SettingsPanel } from './SettingsParts';

const FALLBACK_TIMEZONES = ['UTC', 'Asia/Jerusalem', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];

const TIMEZONES: string[] = (() => {
  const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
  try {
    return fn ? fn('timeZone') : FALLBACK_TIMEZONES;
  } catch {
    return FALLBACK_TIMEZONES;
  }
})();

const BROWSER_TZ = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; }
})();

const DATE_FORMAT_SAMPLES: Record<string, string> = {
  med: 'Jun 28, 2026', dmy_med: '28 Jun 2026', iso: '2026-06-28', dmy: '28/06/2026', mdy: '06/28/2026',
};

const EMPTY: AppConfig = {
  appName: '', timeZone: '', dateFormat: 'med', hour12: true, showResourceGroups: true, policyNameTemplate: '', policyNameTemplateShared: '', proxyDefaultDomain: '',
};

const TIMEZONE_OPTIONS = [
  { value: '', label: `Browser local time${BROWSER_TZ ? ` (${BROWSER_TZ})` : ''}` },
  ...TIMEZONES.map((z) => ({ value: z, label: z.replace(/_/g, ' ') })),
];
const DATE_FORMAT_OPTIONS = DATE_FORMATS.map((f) => ({ value: f, label: DATE_FORMAT_SAMPLES[f] || f }));
const CLOCK_OPTIONS = [
  { value: '12', label: '12-hour (2:30 PM)' },
  { value: '24', label: '24-hour (14:30)' },
];

function TokenChips({ tokens, onInsert }: { tokens: readonly (readonly [string, string])[]; onInsert: (token: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-2">
      {tokens.map(([token, desc]) => (
        <button key={token} type="button" onClick={() => onInsert(token)} title={`${desc} - click to insert`}
          className="inline-flex items-center rounded-md border border-nb-gray-800 bg-nb-gray-900 px-2 py-0.5 font-mono text-[0.74rem] text-nb-gray-300 hover:border-netbird/40 hover:text-netbird transition-colors cursor-pointer">
          {token}
        </button>
      ))}
    </div>
  );
}

const POLICY_TOKENS = [['{resource}', 'Resource Name'], ['{protocol}', 'TCP / UDP / ALL / ICMP']] as const;
const SHARED_TOKENS = [['{service}', 'Cleaned current name'], ['{resource}', 'Resource Name'], ['{protocol}', 'TCP / UDP / ALL / ICMP']] as const;

export function General() {
  const { data, isLoading } = useAppConfig();
  const save = useSaveAppConfig();
  const [form, setForm] = useState<AppConfig>(EMPTY);
  const [saved, setSaved] = useState(false);
  const proxyDomains = useProxyDomains().data || [];
  const tplRef = useRef<HTMLInputElement>(null);
  const sharedRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (data) setForm(generalForm(data)); }, [data]);

  const set = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => setForm((f) => ({ ...f, [key]: value }));
  const preview = useMemo(
    () => formatTimeWith(new Date(), { timeZone: form.timeZone, dateFormat: form.dateFormat, hour12: form.hour12 }),
    [form.timeZone, form.dateFormat, form.hour12],
  );
  const trimmed = form.appName.trim();
  const dirty = generalDirty(form, data);

  const insert = (key: 'policyNameTemplate' | 'policyNameTemplateShared', ref: RefObject<HTMLInputElement | null>, token: string) => {
    const el = ref.current;
    const current = form[key];
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? start;
    const next = insertToken(current, start, end, token);
    set(key, next.text);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  };

  const onSave = async () => {
    if (!trimmed || !dirty) return;
    await save.mutateAsync(generalPayload(form));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="max-w-xl">
      <Intro>The application name and how log times are displayed across the app.</Intro>
      {isLoading ? <SettingsLoading /> : (
        <SettingsPanel className="flex flex-col gap-5 p-5 sm:p-6">
          <FormField label="Application Name">
            <Input
              value={form.appName}
              onChange={(e) => set('appName', e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') onSave(); }}
              placeholder="NetBird Control"
              maxLength={60}
            />
          </FormField>

          <FormField label="Time Zone" help="All log timestamps across the app are shown in this zone.">
            <SelectDropdown value={form.timeZone} onChange={(v) => set('timeZone', v)} showSearch options={TIMEZONE_OPTIONS} />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Date Format">
              <SelectDropdown value={form.dateFormat} onChange={(v) => set('dateFormat', v)} showSearch options={DATE_FORMAT_OPTIONS} />
            </FormField>
            <FormField label="Clock">
              <SelectDropdown value={form.hour12 ? '12' : '24'} onChange={(v) => set('hour12', v === '12')} showSearch options={CLOCK_OPTIONS} />
            </FormField>
          </div>

          <div className="text-sm text-nb-gray-400">
            Preview: <span className="font-medium text-nb-gray-100">{preview}</span>
          </div>

          <FormField label="Policy Name Template"
            help={<>Default name suggested for a NEW resource policy - click a placeholder to insert it. The name updates live in the editor until you type your own; existing policies can be aligned with <b>Tidy Names</b> on the Policies page. Example with this template: <b className="text-nb-gray-100">{templatePreview(form.policyNameTemplate)}</b></>}>
            <Input ref={tplRef} value={form.policyNameTemplate} onChange={(e) => set('policyNameTemplate', e.target.value)} placeholder="{resource} Policy" maxLength={80} />
            <TokenChips tokens={POLICY_TOKENS} onInsert={(t) => insert('policyNameTemplate', tplRef, t)} />
          </FormField>

          <FormField label="Shared-Resource Policy Template"
            help={<>Used by <b>Tidy Names</b> for policies of a resource that holds <b>2+ policies</b> (a merged host with per-service port rules). <b>{'{service}'}</b> = the policy's current name minus generic words (Policy / Access / Rule) - the names keep their identity instead of collapsing into one. Example: <b className="text-nb-gray-100">{sharedTemplatePreview(form.policyNameTemplateShared)}</b></>}>
            <Input ref={sharedRef} value={form.policyNameTemplateShared} onChange={(e) => set('policyNameTemplateShared', e.target.value)} placeholder="{service}" maxLength={80} />
            <TokenChips tokens={SHARED_TOKENS} onInsert={(t) => insert('policyNameTemplateShared', sharedRef, t)} />
          </FormField>

          {proxyDomains.length > 0 && (
            <FormField label="Default Proxy Domain"
              help="Preselected in the domain picker when adding a Reverse Proxy service (the proxy cluster always follows the chosen domain).">
              <SelectDropdown value={form.proxyDefaultDomain} onChange={(v) => set('proxyDefaultDomain', v)} showSearch
                options={[{ value: '', label: 'First Available' }, ...proxyDomains.map((d) => ({ value: d.domain, label: `.${d.domain}` }))]} />
            </FormField>
          )}

          <CheckRow checked={form.showResourceGroups} onChange={(v) => set('showResourceGroups', v)}
            title="Show “Resource Groups” On Resources"
            help="Optional field to add a resource to groups (useful for reusing one policy across many resources). Hide it if you give each resource its own policy." />

          <div className="flex items-center gap-3">
            <Button variant="primary" onClick={onSave} disabled={!trimmed || !dirty || save.isPending}>
              {save.isPending ? 'Saving...' : 'Save'}
            </Button>
            <Feedback saved={saved} error={save.isError ? 'Failed to save' : ''} />
          </div>
        </SettingsPanel>
      )}
    </div>
  );
}
