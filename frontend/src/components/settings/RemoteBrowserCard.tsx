import { useMemo, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, FolderDown, Globe, KeyRound, ShieldCheck, XCircle } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Input } from '@nb/components/Input';
import { SelectDropdown, type SelectOption } from '@nb/components/select/SelectDropdown';
import { FormField } from '@/components/access/AccessFormParts';
import { SmallBadge } from '@/components/access/AccessCells';
import { ApiError } from '@/lib/api';
import { useGroups } from '@/lib/queries';
import { apiText, remoteApi, type BrowserConfig, type BrowserStatus, type RemoteAccessConfig } from '@/lib/remoteAccess';
import { browserFilesPatch, browserSaveError, deviceCount, gatewayState, inRange, validStartPage } from '@/lib/settingsView';
import { FeatureHeader, StepRow, featureCard } from './LaunchNetworkPanel';
import { SettingsModal, ShownOnceValue, ToggleRow } from './SettingsParts';

const BROWSER_DEFAULTS: BrowserConfig = { enabled: false, routerGroupId: '', maxSessions: 5, maxPerUser: 1, keepAliveMin: 15, startPage: '', files: false, transfer: false, filesLimitGb: 2, language: 'en-US', searchEngine: 'google' };
const LANGUAGE_OPTIONS: SelectOption[] = [
  { value: 'en-US', label: 'English' },
  { value: 'he', label: 'עברית' },
];
const languageName = (language: string) => LANGUAGE_OPTIONS.find((o) => o.value === language)?.label ?? LANGUAGE_OPTIONS[0].label;
const SEARCH_ENGINE_OPTIONS: SelectOption[] = [
  { value: 'google', label: 'Google' },
  { value: 'bing', label: 'Bing' },
  { value: 'duckduckgo', label: 'DuckDuckGo' },
];
const searchEngineName = (engine: string) => SEARCH_ENGINE_OPTIONS.find((o) => o.value === engine)?.label ?? SEARCH_ENGINE_OPTIONS[0].label;
const DEFAULT_ROUTER_GROUP = 'Office Peers';
const MAX_SESSIONS = { min: 1, max: 50 };
const MAX_PER_USER = { min: 1, max: 10 };
const KEEP_ALIVE = { min: 1, max: 120 };
const FILES_LIMIT = { min: 1, max: 10 };
const FORM_ID = 'remote-browser-form';
const muted = 'text-sm text-nb-gray-400';
const detail = 'text-[0.78rem] text-nb-gray-400';
const strong = 'font-medium text-nb-gray-200';

const STATE_ICON = {
  ok: <CheckCircle2 size={16} className="shrink-0 text-green-500" />,
  warn: <AlertTriangle size={16} className="shrink-0 text-amber-500" />,
  bad: <XCircle size={16} className="shrink-0 text-red-500" />,
  unknown: <AlertTriangle size={16} className="shrink-0 text-nb-gray-400" />,
};

type Draft = { routerGroupId: string; maxSessions: string; maxPerUser: string; keepAliveMin: string; startPage: string; files: boolean; transfer: boolean; filesLimitGb: string; language: string; searchEngine: string };

function GroupItem({ name, count }: { name: string; count: number }) {
  return (
    <div className="flex flex-col text-sm font-medium min-w-0">
      <span className="text-nb-gray-200 truncate">{name}</span>
      <span className="text-[0.72rem] font-normal text-nb-gray-400">{deviceCount(count)}</span>
    </div>
  );
}

export function RemoteBrowserCard({ config, status, statusLoading, readonly, managedGroupIds }: {
  config: BrowserConfig | undefined;
  status: BrowserStatus | undefined;
  statusLoading: boolean;
  readonly: boolean;
  managedGroupIds: Set<string>;
}) {
  const qc = useQueryClient();
  const groupsQ = useGroups();
  const saved = config || BROWSER_DEFAULTS;
  const [busy, setBusy] = useState<'' | 'toggle' | 'save' | 'key'>('');
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [setupKey, setSetupKey] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);

  const groups = groupsQ.data || [];
  const groupOptions: SelectOption[] = useMemo(() => groups
    .filter((g) => g.name !== 'All' && !managedGroupIds.has(g.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((g) => ({ value: g.id, label: g.name, searchValue: g.name, renderItem: () => <GroupItem name={g.name} count={g.peers_count} /> })), [groups, managedGroupIds]);
  const savedGroup = groups.find((g) => g.id === saved.routerGroupId);
  const groupMissing = !!saved.routerGroupId && groupsQ.isSuccess && !savedGroup;
  const setUp = !!saved.routerGroupId && !groupMissing;
  const badge = !setUp ? 'Not Set Up' : saved.enabled ? 'On' : 'Off';
  const gw = gatewayState(status, statusLoading);

  const store = async (next: BrowserConfig) => {
    try {
      const r = await remoteApi.saveConfig({ browser: next });
      qc.setQueryData<RemoteAccessConfig>(['remote-access-config'], (old) => old && ({ ...old, browser: r.config.browser }));
      return '';
    } catch (e) {
      const out = browserSaveError(e instanceof ApiError ? e.status : null, e instanceof ApiError ? e.message : '');
      if (!out.refused) void qc.invalidateQueries({ queryKey: ['remote-access-config'] });
      return out.text;
    } finally {
      void qc.invalidateQueries({ queryKey: ['remote-access-status'] });
    }
  };

  const toggle = async (enabled: boolean) => {
    setBusy('toggle'); setError('');
    setError(await store({ ...saved, enabled }));
    setBusy('');
  };

  const openEditor = () => {
    const preset = saved.routerGroupId || groups.find((g) => g.name === DEFAULT_ROUTER_GROUP)?.id || '';
    setDraft({
      routerGroupId: preset, maxSessions: String(saved.maxSessions), maxPerUser: String(saved.maxPerUser), keepAliveMin: String(saved.keepAliveMin), startPage: saved.startPage || '',
      ...browserFilesPatch(!!saved.files, !!saved.transfer), filesLimitGb: String(saved.filesLimitGb || BROWSER_DEFAULTS.filesLimitGb),
      language: saved.language || BROWSER_DEFAULTS.language, searchEngine: saved.searchEngine || BROWSER_DEFAULTS.searchEngine,
    });
    setModalError('');
  };
  const closeEditor = () => setDraft(null);
  const patch = (p: Partial<Draft>) => setDraft((d) => d && { ...d, ...p });
  const draftValid = !!draft && !!draft.routerGroupId && inRange(draft.maxSessions, MAX_SESSIONS) && inRange(draft.maxPerUser, MAX_PER_USER)
    && inRange(draft.keepAliveMin, KEEP_ALIVE) && validStartPage(draft.startPage) && inRange(draft.filesLimitGb, FILES_LIMIT);
  const saveDraft = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !draftValid || busy) return;
    setBusy('save'); setModalError('');
    const message = await store({
      ...saved, routerGroupId: draft.routerGroupId, maxSessions: Number(draft.maxSessions), maxPerUser: Number(draft.maxPerUser), keepAliveMin: Number(draft.keepAliveMin), startPage: draft.startPage.trim(),
      ...browserFilesPatch(draft.files, draft.transfer), filesLimitGb: Number(draft.filesLimitGb), language: draft.language, searchEngine: draft.searchEngine,
    });
    setBusy('');
    if (message) setModalError(message); else setDraft(null);
  };

  const createKey = async () => {
    setBusy('key'); setError(''); setSetupKey('');
    try { setSetupKey((await remoteApi.setupKey('web')).key); }
    catch (e) { setError(apiText(e, "The setup key couldn't be created. Try again.")); }
    finally { setBusy(''); }
  };

  const switchLocked = readonly || !!busy || (!saved.enabled && !setUp);
  const digitsOnly = (v: string) => v.replace(/\D/g, '');

  return (
    <div className={featureCard}>
      <FeatureHeader
        icon={<Globe size={20} />}
        title="Remote Browser"
        badges={<SmallBadge variant={badge === 'On' ? 'green' : 'gray'}>{badge}</SmallBadge>}
        description="Users open a browser for public websites. Nothing internal can be reached from it."
        switchLabel="Turn On The Remote Browser"
        checked={saved.enabled}
        switchLocked={switchLocked}
        onChange={(v) => { void toggle(v); }}
        lockHint={!saved.enabled && !setUp && !readonly ? 'Choose an exit group to turn this on.' : undefined}
        readonly={readonly}
      />

      <StepRow n={1} done={setUp} label="Exit Group" actions={(
        <Button size="xs" variant={setUp ? 'secondary' : 'primary'} onClick={openEditor} disabled={readonly || !!busy}>{setUp ? 'Change' : 'Choose Group'}</Button>
      )}>
        {savedGroup ? (
          <>
            <div className="text-sm font-semibold text-nb-gray-100 break-words">{savedGroup.name}</div>
            <div className={detail}>Sites see the internet address of these routing peers.</div>
          </>
        ) : groupMissing ? (
          <span className="text-sm text-amber-400">The chosen group no longer exists in NetBird. Choose another one.</span>
        ) : (
          <span className={muted}>The routing peers the browser goes out through</span>
        )}
      </StepRow>

      <StepRow n={2} done={gw.tone === 'ok'} label="Gateway" actions={(
        <Button size="xs" variant="secondary" onClick={() => { void createKey(); }} disabled={readonly || !!busy}>
          <KeyRound size={14} /> {busy === 'key' ? 'Creating...' : 'Create Setup Key'}
        </Button>
      )}>
        <div className="flex items-start gap-2">
          <span className="mt-0.5">{STATE_ICON[gw.tone]}</span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-nb-gray-100">{gw.label}</div>
            {gw.detail && <div className={`${detail} break-words`}>{gw.detail}</div>}
          </div>
        </div>
        {setupKey && (
          <div className="mt-3">
            <ShownOnceValue label={<><code>REMOTE_BROWSER_GATEWAY_SETUP_KEY</code> - shown once. Copy it now.</>} value={setupKey} />
          </div>
        )}
      </StepRow>

      <StepRow n={3} done label="Limits" actions={(
        <Button size="xs" variant="secondary" onClick={openEditor} disabled={readonly || !!busy}>Change</Button>
      )}>
        <div className="text-sm text-nb-gray-200">
          Up to <b>{saved.maxSessions}</b> browser{saved.maxSessions === 1 ? '' : 's'} at a time, <b>{saved.maxPerUser}</b> per user
        </div>
        <div className={detail}>
          A browser keeps running {saved.keepAliveMin} minute{saved.keepAliveMin === 1 ? '' : 's'} after its user disconnects.
        </div>
        <div className={`${detail} break-all`}>
          {saved.startPage ? <>New browsers open <span className={strong}>{saved.startPage}</span></> : 'New browsers open a blank page.'}
        </div>
        <div className={detail}>
          New browsers use <bdi className={strong}>{languageName(saved.language)}</bdi>, and the address bar searches with <bdi className={strong}>{searchEngineName(saved.searchEngine)}</bdi>.
        </div>
      </StepRow>

      <StepRow n={4} done label="Files" actions={(
        <Button size="xs" variant="secondary" onClick={openEditor} disabled={readonly || !!busy}>Change</Button>
      )}>
        <div className="flex items-start gap-2">
          <FolderDown size={16} className={saved.files ? 'mt-0.5 shrink-0 text-netbird' : 'mt-0.5 shrink-0 text-nb-gray-400'} />
          <div className="min-w-0">
            <div className="text-sm text-nb-gray-200">
              {!saved.files ? 'Downloads and uploads are blocked in the browser'
                : saved.transfer ? 'Files In The Browser, and transfers to and from computers' : 'Files In The Browser, without transfers to computers'}
            </div>
            {saved.files && (
              <div className={detail}>Up to {saved.filesLimitGb} GB per browser. Files are deleted when the browser closes.</div>
            )}
          </div>
        </div>
      </StepRow>

      {error && <p role="alert" className="border-t border-nb-gray-900 px-4 py-3 sm:px-5 text-sm text-red-500 break-words">{error}</p>}

      {draft && (
        <SettingsModal
          title="Remote Browser Settings"
          icon={<Globe size={18} />}
          busy={busy === 'save'}
          onClose={closeEditor}
          maxWidthClass="max-w-2xl"
          testId="remote-browser-settings"
          footerNote={(
            <span className="flex min-w-0 items-center gap-1.5 text-[0.75rem] text-nb-gray-400">
              <ShieldCheck size={14} className="shrink-0" /> {saved.enabled ? "Updates the browser's route in NetBird." : 'Nothing in NetBird changes until you turn it on.'}
            </span>
          )}
          footer={(
            <>
              <Button variant="secondary" type="button" onClick={closeEditor} disabled={busy === 'save'}>Cancel</Button>
              <Button variant="primary" type="submit" form={FORM_ID} disabled={!draftValid || busy === 'save'}>
                {busy === 'save' ? 'Saving...' : 'Save'}
              </Button>
            </>
          )}
        >
          <form id={FORM_ID} onSubmit={(e) => void saveDraft(e)} className="flex flex-col gap-4">
            <FormField label="Exit Group" help="The browser reaches the internet through this group's routing peers, and sites see their address.">
              <SelectDropdown options={groupOptions} value={draft.routerGroupId} showSearch isLoading={groupsQ.isLoading}
                placeholder={groupsQ.isLoading ? 'Loading Groups...' : 'Choose Group'} searchPlaceholder="Search groups..."
                onChange={(v) => patch({ routerGroupId: v })} />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Browsers At A Time" help="For all users together, 1 to 50.">
                <Input inputMode="numeric" value={draft.maxSessions} aria-invalid={!inRange(draft.maxSessions, MAX_SESSIONS) || undefined}
                  onChange={(e) => patch({ maxSessions: digitsOnly(e.target.value) })} />
              </FormField>
              <FormField label="Browsers Per User" help="How many one user may have open, 1 to 10.">
                <Input inputMode="numeric" value={draft.maxPerUser} aria-invalid={!inRange(draft.maxPerUser, MAX_PER_USER) || undefined}
                  onChange={(e) => patch({ maxPerUser: digitsOnly(e.target.value) })} />
              </FormField>
              <FormField label="Keep Running After Disconnect (Minutes)" help="So the user can come back to it, 1 to 120.">
                <Input inputMode="numeric" value={draft.keepAliveMin} aria-invalid={!inRange(draft.keepAliveMin, KEEP_ALIVE) || undefined}
                  onChange={(e) => patch({ keepAliveMin: digitsOnly(e.target.value) })} />
              </FormField>
            </div>
            <FormField label="Start Page" help="The page a new browser opens on. Leave it empty for a blank page.">
              <Input inputMode="url" placeholder="https://portal.example.com" value={draft.startPage} aria-invalid={!validStartPage(draft.startPage) || undefined}
                onChange={(e) => patch({ startPage: e.target.value })} />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Browser Language" help="The language of the browser's menus and the language websites are asked for. New browsers only.">
                <SelectDropdown options={LANGUAGE_OPTIONS} value={draft.language} showSearch onChange={(v) => patch({ language: v })} />
              </FormField>
              <FormField label="Search Engine" help="What the address bar searches with. Open browsers switch too.">
                <SelectDropdown options={SEARCH_ENGINE_OPTIONS} value={draft.searchEngine} showSearch onChange={(v) => patch({ searchEngine: v })} />
              </FormField>
            </div>
            <div className="border-t border-nb-gray-900 pt-4">
              <ToggleRow title="Files In The Browser" checked={draft.files}
                help="Users can download files in the browser and upload them to websites. The files are deleted when the browser closes."
                onChange={(v) => patch(browserFilesPatch(v, draft.transfer))} />
              <ToggleRow title="Transfer Files To And From Computers" checked={draft.files && draft.transfer} disabled={!draft.files}
                help={draft.files ? "Users can copy the browser's files to their computer, and files from their computer into the browser." : 'Turn on Files In The Browser first.'}
                onChange={(v) => patch(browserFilesPatch(draft.files, v))} />
            </div>
            <FormField label="Storage Per Browser (GB)" help="How much one browser's files may take, 1 to 10. The server's disk needs about this much for each browser at a time.">
              <Input inputMode="numeric" value={draft.filesLimitGb} aria-invalid={!inRange(draft.filesLimitGb, FILES_LIMIT) || undefined}
                onChange={(e) => patch({ filesLimitGb: digitsOnly(e.target.value) })} />
            </FormField>
            {modalError && <Callout variant="error">{modalError}</Callout>}
          </form>
        </SettingsModal>
      )}
    </div>
  );
}
