import { useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, KeyRound, Plus, Server, Trash2, XCircle } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Checkbox } from '@nb/components/Checkbox';
import { Input } from '@nb/components/Input';
import { Textarea } from '@nb/components/Textarea';
import { SelectDropdown, type SelectOption } from '@nb/components/select/SelectDropdown';
import { FormField } from '@/components/access/AccessFormParts';
import { SmallBadge } from '@/components/access/AccessCells';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useAccessProfiles, useNetworks } from '@/lib/queries';
import { OPS_PATHS } from '@/lib/operationsPages';
import { gatewaysSummary, remoteApi, type CreateResourcesConfig, type LaunchNetworkResult, type RdpDisplay, type RemoteAccessConfig, type SshTerminal } from '@/lib/remoteAccess';
import { CREATE_DEFAULTS, crInUse, crStatus, digits, remoteSaveError, remoteSavedText, remoteSavePayload } from '@/lib/settingsView';
import { ConnectionSettingsCard } from './ConnectionSettingsCard';
import { FeatureHeader, LaunchNetworkRow, StepRow, featureCard } from './LaunchNetworkPanel';
import { RemoteBrowserCard } from './RemoteBrowserCard';
import { CheckRow, Feedback, Intro, PanelTitle, SettingsLoading, SettingsPanel, ShownOnceValue, ToggleRow } from './SettingsParts';

function StatusLine({ ok, warn, label, detail }: { ok: boolean | null; warn?: boolean; label: string; detail?: ReactNode }) {
  const icon = ok === null ? <AlertTriangle size={16} className="text-nb-gray-400" />
    : ok ? <CheckCircle2 size={16} className="text-green-500" />
      : warn ? <AlertTriangle size={16} className="text-amber-500" /> : <XCircle size={16} className="text-red-500" />;
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5">{icon}</span>
      <div className="min-w-0">
        <div className="text-sm font-medium text-nb-gray-100">{label}</div>
        {detail && <div className="text-[0.8rem] text-nb-gray-400 break-words">{detail}</div>}
      </div>
    </div>
  );
}

const LAYOUT_NAMES: Record<string, string> = {
  'en-us-qwerty': 'English (US)', 'en-gb-qwerty': 'English (UK)', 'cs-cz-qwertz': 'Czech', 'da-dk-qwerty': 'Danish',
  'de-ch-qwertz': 'German (Switzerland)', 'de-de-qwertz': 'German', 'es-es-qwerty': 'Spanish', 'es-latam-qwerty': 'Spanish (Latin America)',
  'fr-be-azerty': 'French (Belgium)', 'fr-ca-qwerty': 'French (Canada)', 'fr-ch-qwertz': 'French (Switzerland)', 'fr-fr-azerty': 'French',
  'hu-hu-qwertz': 'Hungarian', 'it-it-qwerty': 'Italian', 'ja-jp-qwerty': 'Japanese', 'no-no-qwerty': 'Norwegian', 'pl-pl-qwerty': 'Polish',
  'pt-br-qwerty': 'Portuguese (Brazil)', 'pt-pt-qwerty': 'Portuguese', 'ro-ro-qwerty': 'Romanian', 'sv-se-qwerty': 'Swedish', 'tr-tr-qwerty': 'Turkish',
  failsafe: 'Unicode Only (Failsafe)',
};
const DEPTH_NAMES: Record<number, string> = { 8: '8-Bit (256 Colors)', 16: '16-Bit', 24: '24-Bit', 32: '32-Bit (Full Color)' };
const SCHEME_NAMES: Record<string, string> = { 'gray-black': 'Gray On Black', 'black-white': 'Black On White', 'green-black': 'Green On Black', 'white-black': 'White On Black' };
const RDP_EFFECTS: { key: 'fontSmoothing' | 'wallpaper' | 'theming' | 'fullWindowDrag' | 'desktopComposition' | 'menuAnimations'; label: string; hint: string }[] = [
  { key: 'fontSmoothing', label: 'Font Smoothing (ClearType)', hint: 'Smooth text. Costs little.' },
  { key: 'wallpaper', label: 'Desktop Wallpaper', hint: 'Costs bandwidth, mostly on the first screen.' },
  { key: 'theming', label: 'Windows Themes', hint: 'Themed buttons and windows instead of the classic look.' },
  { key: 'fullWindowDrag', label: 'Window Contents While Dragging', hint: 'Costs bandwidth while a window moves.' },
  { key: 'desktopComposition', label: 'Desktop Composition', hint: 'Transparent window borders and shadows.' },
  { key: 'menuAnimations', label: 'Menu Animations', hint: 'Menus fade and slide.' },
];

const box = 'rounded-md border border-nb-gray-900 bg-nb-gray-930/40 p-3.5';
const muted = 'text-sm text-nb-gray-400';

function WhoCanUseIt({ allowAll, onChange }: { allowAll: boolean; onChange: (v: boolean) => void }) {
  const choices: { value: boolean; text: ReactNode }[] = [
    { value: false, text: <>Only users with the <b>Browser Remote Access</b> permission (Settings → Permissions)</> },
    { value: true, text: <>Every signed-in user - each still reaches only what their own NetBird access allows</> },
  ];
  return (
    <FormField label="Who Can Use It">
      <div role="radiogroup" aria-label="Who Can Use It" className="flex flex-col gap-2.5 mt-1">
        {choices.map((c) => (
          <label key={String(c.value)} className="flex items-start gap-2.5 text-sm text-nb-gray-200 cursor-pointer min-w-0">
            <input type="radio" name="remote-access-who" className="mt-1 shrink-0 accent-netbird" checked={allowAll === c.value} onChange={() => onChange(c.value)} />
            <span className="min-w-0 break-words">{c.text}</span>
          </label>
        ))}
      </div>
    </FormField>
  );
}

export function RemoteAccessSettings() {
  const qc = useQueryClient();
  const cfgQ = useQuery({ queryKey: ['remote-access-config'], queryFn: remoteApi.config });
  const statusQ = useQuery({ queryKey: ['remote-access-status'], queryFn: remoteApi.status, refetchInterval: 30000 });
  const networksQ = useNetworks();
  const profilesQ = useAccessProfiles();
  const createdQ = useQuery({ queryKey: ['remote-access-created'], queryFn: remoteApi.createdResources, refetchInterval: 30000 });
  const [form, setForm] = useState<RemoteAccessConfig | null>(null);
  const [keys, setKeys] = useState<{ address: string; key: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');
  const [setupKey, setSetupKey] = useState<{ kind: 'ip' | 'names'; key: string; expires: string } | null>(null);
  const [keyBusy, setKeyBusy] = useState<'' | 'ip' | 'names'>('');
  const [keyError, setKeyError] = useState('');
  const [savedCr, setSavedCr] = useState<CreateResourcesConfig | null>(null);

  useEffect(() => {
    if (cfgQ.data && !form) {
      setForm(cfgQ.data);
      setSavedCr(cfgQ.data.createResources || CREATE_DEFAULTS);
      setKeys(Object.entries(cfgQ.data.sshHostKeys || {}).map(([address, key]) => ({ address, key })));
    }
  }, [cfgQ.data, form]);

  if (cfgQ.isLoading) return <SettingsLoading />;
  if (!form) return cfgQ.isError ? <Callout variant="error">The Remote Access settings could not be loaded.</Callout> : <SettingsLoading />;
  const set = <K extends keyof RemoteAccessConfig>(k: K, v: RemoteAccessConfig[K]) => { setForm({ ...form, [k]: v }); setSaved(''); };
  const st = statusQ.data;
  const cr = form.createResources || CREATE_DEFAULTS;
  const setCr = (patch: Partial<CreateResourcesConfig>) => set('createResources', { ...cr, ...patch });
  const refreshCreated = () => {
    qc.invalidateQueries({ queryKey: ['remote-access-created'] });
    qc.invalidateQueries({ queryKey: ['networks'] });
    qc.invalidateQueries({ queryKey: ['network-detail'] });
  };

  const save = async () => {
    setSaving(true); setError(''); setSaved('');
    try {
      const r = await remoteApi.saveConfig(remoteSavePayload(form, keys, savedCr));
      setForm(r.config);
      qc.setQueryData<RemoteAccessConfig>(['remote-access-config'], (old) => ({ ...old, ...r.config }));
      setSavedCr(r.config.createResources || CREATE_DEFAULTS);
      setSaved(remoteSavedText(r.sync?.removed));
      qc.invalidateQueries({ queryKey: ['remote-access-status'] });
      qc.invalidateQueries({ queryKey: ['me'] });
      refreshCreated();
    } catch (e) {
      const out = remoteSaveError(e instanceof ApiError ? e.status : null, e instanceof ApiError ? e.message : '');
      setError(out.text);
      if (!out.refused) {
        qc.invalidateQueries({ queryKey: ['remote-access-config'] });
        refreshCreated();
      }
    } finally {
      setSaving(false);
    }
  };

  const createKey = async (kind: 'ip' | 'names') => {
    setKeyBusy(kind); setKeyError('');
    try { setSetupKey({ kind, ...(await remoteApi.setupKey(kind)) }); }
    catch (e) { setKeyError(e instanceof ApiError ? e.message : 'The setup key could not be created.'); }
    finally { setKeyBusy(''); }
  };

  const setRdp = <K extends keyof RdpDisplay>(k: K, v: RdpDisplay[K]) => set('rdp', { ...form.rdp, [k]: v });
  const setSsh = <K extends keyof SshTerminal>(k: K, v: SshTerminal[K]) => set('ssh', { ...form.ssh, [k]: v });
  const opts = form.options || { rdpLayouts: [form.rdp.serverLayout], rdpColorDepths: [form.rdp.colorDepth], sshColorSchemes: [form.ssh.colorScheme] };
  const depthOptions: SelectOption[] = opts.rdpColorDepths.map((d) => ({ value: String(d), label: DEPTH_NAMES[d] || `${d}-Bit` }));
  const layoutOptions: SelectOption[] = opts.rdpLayouts.map((l) => ({ value: l, label: LAYOUT_NAMES[l] || l }));
  const schemeOptions: SelectOption[] = opts.sshColorSchemes.map((s) => ({ value: s, label: SCHEME_NAMES[s] || s }));

  const launchNetworkId = (savedCr || CREATE_DEFAULTS).networkId;
  const toggleNetwork = (id: string) => {
    if (id === launchNetworkId) return;
    set('networks', form.networks.includes(id) ? form.networks.filter((n) => n !== id) : [...form.networks, id]);
  };
  const onLaunchNetwork = (r: Pick<LaunchNetworkResult, 'config'>) => {
    const newId = r.config.createResources.networkId;
    const off = newId ? {} : { enabled: false };
    setForm((f) => f && ({
      ...f,
      networks: newId ? [...f.networks.filter((n) => n !== newId), newId] : f.networks,
      createResources: { ...(f.createResources || CREATE_DEFAULTS), networkId: newId, ...off },
    }));
    setSavedCr((s) => ({ ...(s || CREATE_DEFAULTS), networkId: newId, ...off }));
    qc.setQueryData<RemoteAccessConfig>(['remote-access-config'], (old) => old && ({ ...old, networks: r.config.networks, createResources: r.config.createResources }));
    refreshCreated();
  };

  const created = createdQ.data;
  const crReadonly = !!form.readonly || !!created?.readonly;
  const managedIds = new Set(Object.values(form.managed || {}).filter(Boolean));
  const sharedProfiles = (profilesQ.data || []).filter((p) => p.shared).sort((a, b) => a.name.localeCompare(b.name));
  const chosenProfile = sharedProfiles.find((p) => p.id === Number(cr.profileId));
  const profileOptions: SelectOption[] = [
    { value: '0', label: 'None' },
    ...sharedProfiles.map((p) => ({ value: String(p.id), label: p.name })),
    ...(cr.profileId && !chosenProfile && !profilesQ.isLoading ? [{ value: String(cr.profileId), label: `Profile #${cr.profileId} (not available)` }] : []),
  ];
  const inUse = crInUse(created?.items || []);
  const crNetMissing = !!launchNetworkId && networksQ.isSuccess && !(networksQ.data || []).some((n) => n.id === launchNetworkId);
  const crReady = !!launchNetworkId && !crNetMissing && !!Number(cr.profileId);
  const crBadge = crStatus(savedCr);
  const crSwitchLocked = crReadonly || (!cr.enabled && !crReady);
  const networks = networksQ.data || [];
  const numberField = (label: string, k: 'maxSessionsPerUser' | 'maxSessionsTotal' | 'idleTimeoutMin' | 'maxDurationHours') => (
    <FormField label={label}>
      <Input inputMode="numeric" value={String(form[k])} onChange={(e) => set(k, digits(e.target.value))} />
    </FormField>
  );

  return (
    <div className="max-w-3xl flex flex-col gap-5">
      <Intro className="mb-0">
        Let users open RDP and SSH sessions from the browser through the Browser Gateway - NetBird peers next to this app.
        Each session is checked against the user's own NetBird access. The gateways reach only servers in the networks you pick here,
        once someone has opened a session to them, unless one of your NetBird policies lets them reach more. Servers added by launch links are
        public, so the app doesn't check that for their group.
        The IP gateway serves IPv4 addresses. The names gateway, which is optional, serves host names of NetBird domain resources.
      </Intro>

      {!form.ssoEnabled && (
        <Callout variant="warning">Remote access needs SSO: without sign-in there is no NetBird identity to check access against. Configure SSO first.</Callout>
      )}
      {form.readonly && (
        <Callout variant="warning">This instance is read-only (NETBIRD_READONLY=true), so the gateway's NetBird objects can't be created or updated.</Callout>
      )}

      <SettingsPanel>
        {statusQ.isLoading ? <StatusLine ok={null} label="Checking The Gateways..." />
          : st ? (() => {
            const g = gatewaysSummary(st);
            return <StatusLine ok={g.ok} warn={g.warn} label={g.label} detail={g.ok ? undefined : 'Details in Operations → Remote Access Health.'} />;
          })()
            : <StatusLine ok={false} label="The Status Could Not Be Loaded" />}
      </SettingsPanel>

      <SettingsPanel>
        <ToggleRow title="Enable Browser Remote Access" checked={form.enabled} onChange={(v) => set('enabled', v)}
          help="Turning it off closes every open session at once and disables the gateway's NetBird policy." />
      </SettingsPanel>

      <WhoCanUseIt allowAll={form.allowAll} onChange={(v) => set('allowAll', v)} />

      <FormField label="Networks Open To The Gateway" help="Servers in these networks can be opened from the browser: IPv4 host and subnet resources through the IP gateway, exact domain resources through the names gateway. A server joins its gateway's targets only when someone opens a session to it. Keep this list as small as possible, and don't open two networks whose host names can resolve to the same private address.">
        <div className={cn(box, 'max-h-64 overflow-auto flex flex-col gap-2 mt-1')}>
          {networksQ.isLoading ? <span className={muted}>Loading networks...</span>
            : networks.length === 0 ? <span className={muted}>No networks found.</span>
              : networks.map((n) => {
                const locked = n.id === launchNetworkId;
                return (
                  <label key={n.id} className={cn('flex flex-wrap items-center gap-2 text-sm text-nb-gray-200 min-w-0', locked ? 'cursor-default' : 'cursor-pointer')}>
                    <Checkbox checked={locked || form.networks.includes(n.id)} disabled={locked} onCheckedChange={() => toggleNetwork(n.id)} />
                    <span className="min-w-0 break-words">{n.name || n.id}</span>
                    {typeof n.resources === 'number' && <span className="text-[0.75rem] text-nb-gray-400">{n.resources} resources</span>}
                    {locked && <SmallBadge variant="blue">Used by launch links</SmallBadge>}
                  </label>
                );
              })}
        </div>
      </FormField>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {numberField('Sessions Per User', 'maxSessionsPerUser')}
        {numberField('Sessions In Total', 'maxSessionsTotal')}
        {numberField('Idle Timeout (Minutes)', 'idleTimeoutMin')}
        {numberField('Maximum Session Length (Hours)', 'maxDurationHours')}
        <FormField label="Keep Opened Servers Available For (Hours)" help="After a session starts, its server stays open to the gateway this long (1 to 72), so the next session to it opens at once. An open session keeps it open.">
          <Input inputMode="numeric" value={String(form.holdHours ?? 10)} onChange={(e) => set('holdHours', digits(e.target.value))} />
        </FormField>
      </div>

      <SettingsPanel>
        <ToggleRow title="Allow Clipboard" checked={form.clipboard} onChange={(v) => set('clipboard', v)}
          help="Copy and paste text between the browser and RDP or SSH sessions. RDP and SSH sessions never transfer files." />
      </SettingsPanel>

      <SettingsPanel className="flex flex-col gap-4">
        <PanelTitle className="mb-0" title="RDP Display" description="Applies to sessions opened after saving." />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Colors" help="Below 32-bit, the RDP graphics pipeline (GFX) is turned off.">
            <SelectDropdown value={String(form.rdp.colorDepth)} onChange={(v) => setRdp('colorDepth', Number(v))} showSearch options={depthOptions} />
          </FormField>
          <FormField label="Keyboard Layout" help="The layout of the remote server. Characters it doesn't have are sent as Unicode text.">
            <SelectDropdown value={form.rdp.serverLayout} onChange={(v) => setRdp('serverLayout', v)} showSearch options={layoutOptions} />
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {RDP_EFFECTS.map((f) => (
            <CheckRow key={f.key} checked={form.rdp[f.key]} onChange={(v) => setRdp(f.key, v)} title={f.label} help={f.hint} />
          ))}
        </div>

        <PanelTitle className="mb-0 border-t border-nb-gray-900 pt-4" title="SSH Terminal" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Font Size">
            <Input inputMode="numeric" value={String(form.ssh.fontSize)} onChange={(e) => setSsh('fontSize', digits(e.target.value))} />
          </FormField>
          <FormField label="Colors">
            <SelectDropdown value={form.ssh.colorScheme} onChange={(v) => setSsh('colorScheme', v)} showSearch options={schemeOptions} />
          </FormField>
        </div>
      </SettingsPanel>

      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_8rem] gap-4">
        <FormField label="guacd Address" help="The IP gateway's guacd, as this app reaches it."><Input value={form.guacdHost} onChange={(e) => set('guacdHost', e.target.value)} /></FormField>
        <FormField label="guacd Port"><Input inputMode="numeric" value={String(form.guacdPort)} onChange={(e) => set('guacdPort', digits(e.target.value))} /></FormField>
        <FormField label="Names guacd Address" help="The names gateway's guacd, as this app reaches it."><Input value={form.namesGuacdHost} onChange={(e) => set('namesGuacdHost', e.target.value)} /></FormField>
        <FormField label="Names guacd Port"><Input inputMode="numeric" value={String(form.namesGuacdPort)} onChange={(e) => set('namesGuacdPort', digits(e.target.value))} /></FormField>
      </div>

      <FormField label="SSH Host Keys" help="Optional. When a server has a host key here, SSH sessions to it verify the key and refuse a mismatch. Without one, the server's identity is not verified. RDP server certificates are not verified.">
        <div className="flex flex-col gap-2 mt-1">
          {keys.map((k, i) => (
            <div key={i} className={cn(box, 'flex flex-col gap-2')}>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Input placeholder="10.0.0.5 or server.example.com" value={k.address} onChange={(e) => setKeys(keys.map((x, j) => (j === i ? { ...x, address: e.target.value } : x)))} />
                </div>
                <Button variant="secondary" className="!px-3 shrink-0" onClick={() => setKeys(keys.filter((_, j) => j !== i))} aria-label="Remove host key" title="Remove host key"><Trash2 size={15} /></Button>
              </div>
              <Textarea placeholder="ssh-ed25519 AAAA..." rows={2} spellCheck={false} value={k.key} onChange={(e) => setKeys(keys.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} />
            </div>
          ))}
          <div><Button variant="secondary" size="xs" onClick={() => setKeys([...keys, { address: '', key: '' }])}><Plus size={14} /> Add Host Key</Button></div>
        </div>
      </FormField>

      <div className={featureCard}>
        <FeatureHeader
          icon={<Server size={20} />}
          title="Servers From Launch Links"
          badges={(
            <>
              <SmallBadge variant={crBadge === 'On' ? 'green' : 'gray'}>{crBadge}</SmallBadge>
              {crNetMissing && <SmallBadge variant="yellow"><AlertTriangle size={11} /> Network Missing</SmallBadge>}
            </>
          )}
          description="Launch links can add a public server NetBird doesn't have yet. It's removed after the hold time."
          switchLabel="Add Missing Servers From Launch Links"
          checked={cr.enabled}
          switchLocked={crSwitchLocked}
          onChange={(v) => setCr({ enabled: v })}
          lockHint={!cr.enabled && !crReady && !crReadonly ? 'Set a network and an Access Profile to turn this on.' : undefined}
          readonly={crReadonly}
        />

        <LaunchNetworkRow networkId={launchNetworkId} readonly={crReadonly} managedGroupIds={managedIds} onDone={onLaunchNetwork}
          inUse={inUse} done={!!launchNetworkId && !crNetMissing} />

        <StepRow n={2} done={!!chosenProfile} label="Who Can Reach Them" actions={(
          <Link className="text-[0.82rem] font-medium text-netbird hover:underline underline-offset-4" to={OPS_PATHS.profiles}>Manage Access Profiles</Link>
        )}>
          <div className="max-w-xs">
            <SelectDropdown options={profileOptions} value={String(Number(cr.profileId) || 0)} disabled={crReadonly} showSearch isLoading={profilesQ.isLoading}
              placeholder={profilesQ.isLoading ? 'Loading Profiles...' : 'Choose Access Profile'}
              onChange={(v) => setCr({ profileId: Number(v) || 0 })} />
          </div>
          {!Number(cr.profileId) && !!cr.groupId && (
            <div className="mt-1.5 text-[0.78rem] text-amber-400">Choose an Access Profile before turning this on.</div>
          )}
        </StepRow>

        <StepRow n={3} done={crReady} label="Limit">
          <div className="flex flex-wrap items-center gap-2 text-sm text-nb-gray-200">
            Up to
            <div className="w-20">
              <Input inputMode="numeric" aria-label="Most servers at a time (1 to 500)" className="text-center font-semibold" value={String(cr.max)} disabled={crReadonly}
                onChange={(e) => setCr({ max: digits(e.target.value) })} />
            </div>
            servers at a time
          </div>
        </StepRow>

        <div className="flex items-center gap-2 border-t border-nb-gray-900 bg-nb-gray-930/40 px-4 py-3 sm:px-5 text-[0.78rem] text-nb-gray-400">
          <KeyRound size={13} className="shrink-0" /> The API key also needs the Create Missing Resources permission (Settings → API Keys).
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => void save()} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
        <Feedback saved={!!saved} savedText={saved} error={error} />
      </div>

      <ConnectionSettingsCard connections={cfgQ.data?.connections || {}} />

      <RemoteBrowserCard config={cfgQ.data?.browser} status={st?.browser} statusLoading={statusQ.isLoading}
        readonly={!!form.readonly} managedGroupIds={managedIds} />

      <SettingsPanel>
        <PanelTitle className="mb-1" title="Enroll The Gateways" />
        <p className="text-[0.82rem] text-nb-gray-400 mb-3">
          Each button creates a one-time NetBird setup key (valid for 1 day) for one gateway.
          Put it in <code>.env</code> as <code>REMOTE_GATEWAY_SETUP_KEY</code> or <code>REMOTE_NAMES_GATEWAY_SETUP_KEY</code> and keep it there:
          the gateway needs it at every start, and a used key can't enroll anything else. Then start the gateways
          with <code>netbird-docker-compose-files/docker-compose-remote-access.yml</code>. docs/remote-access.md has the steps and the host firewall rules.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="xs" onClick={() => void createKey('ip')} disabled={!!keyBusy || form.readonly}><KeyRound size={15} /> {keyBusy === 'ip' ? 'Creating...' : 'Create IP Gateway Setup Key'}</Button>
          <Button variant="secondary" size="xs" onClick={() => void createKey('names')} disabled={!!keyBusy || form.readonly}><KeyRound size={15} /> {keyBusy === 'names' ? 'Creating...' : 'Create Names Gateway Setup Key'}</Button>
        </div>
        {keyError && <p role="alert" className="mt-3 text-sm text-red-500 break-words">{keyError}</p>}
        {setupKey && (
          <div className="mt-3">
            <ShownOnceValue label={`${setupKey.kind === 'names' ? 'REMOTE_NAMES_GATEWAY_SETUP_KEY' : 'REMOTE_GATEWAY_SETUP_KEY'} - shown once. Copy it now.`} value={setupKey.key} />
          </div>
        )}
      </SettingsPanel>
    </div>
  );
}
