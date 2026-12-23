import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Bookmark, MonitorCog, MoreHorizontal, Plus } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@nb/components/DropdownMenu';
import { Input } from '@nb/components/Input';
import { SelectDropdown, type SelectOption } from '@nb/components/select/SelectDropdown';
import { ToggleSwitch } from '@nb/components/ToggleSwitch';
import { FormField } from '@/components/access/AccessFormParts';
import { DEFAULT_PORT, apiText, cleanAddressInput, remoteApi, type ConnectionSettings, type RemoteAccessConfig, type SavedConnections, type TargetProtocol, type UserNameMode } from '@/lib/remoteAccess';
import { SCREEN_SIZES, connectionDraft, connectionPayload, connectionValid, screenText, validBookmarkPort, validHeight, validWidth, type ConnectionDraft } from '@/lib/settingsView';
import { featureCard } from './LaunchNetworkPanel';
import { SettingsModal } from './SettingsParts';

const FORM_ID = 'connection-settings-form';
const SIZE_OPTIONS: SelectOption[] = [
  { value: 'auto', label: 'Automatic' },
  ...SCREEN_SIZES.map((size) => ({ value: size, label: size.replace('x', ' × ') })),
  { value: 'custom', label: 'Custom' },
];
const PROTOCOL_OPTIONS: SelectOption[] = [{ value: 'rdp', label: 'RDP' }, { value: 'ssh', label: 'SSH' }];
const USER_NAME_LABELS: Record<UserNameMode, string> = { ask: 'Ask The User', signedIn: 'Signed-In User', custom: 'Custom' };
const USER_NAME_HELP: Record<UserNameMode, string> = {
  ask: 'The user types it at every sign-in.',
  signedIn: "The name the user signed in to this app with, without @ and what follows it. The user can change it.",
  custom: 'The same name for everyone. The user can change it.',
};
const USER_NAME_OPTIONS: SelectOption[] = Object.entries(USER_NAME_LABELS).map(([value, label]) => ({ value, label }));
const digitsOnly = (v: string) => v.replace(/\D/g, '');
const cell = 'px-4 py-3 sm:px-5';

function ConnectionRow({ server, settings, busy, onEdit, onDelete }: {
  server: string; settings: ConnectionSettings; busy: boolean; onEdit: () => void; onDelete: () => void;
}) {
  return (
    <tr className="border-t border-nb-gray-900 text-nb-gray-200">
      <td className={cell}>
        <span className="break-all font-medium text-nb-gray-100">{server}</span>
        {settings.bookmark && <span className="mt-0.5 flex items-center gap-1 break-words text-xs text-nb-gray-400"><Bookmark size={12} className="shrink-0" aria-label="Bookmark" /> {settings.bookmark.name}</span>}
      </td>
      <td className={`${cell} whitespace-nowrap`}>{screenText(settings.screen)}</td>
      <td className={`${cell} break-words`}>{settings.userName === 'custom' ? settings.customUserName : USER_NAME_LABELS[settings.userName]}</td>
      <td className={`${cell} break-words`}>{settings.domain || <span className="text-nb-gray-400">Not Set</span>}</td>
      <td className={`${cell} text-right`}>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size="xs" className="!px-2.5" disabled={busy} aria-label={`Actions for ${server}`} title="Actions"><MoreHorizontal size={16} /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
            <DropdownMenuItem variant="danger" onClick={onDelete}>Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  );
}

export function ConnectionSettingsCard({ connections }: { connections: Record<string, ConnectionSettings> }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<ConnectionDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const servers = Object.keys(connections).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const patch = (p: Partial<ConnectionDraft>) => setDraft((d) => d && { ...d, ...p });
  const openEditor = (d: ConnectionDraft) => { setModalError(''); setError(''); setDraft(d); };
  const apply = (r: SavedConnections) => qc.setQueryData<RemoteAccessConfig>(['remote-access-config'], (old) => old && { ...old, connections: r.connections });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !connectionValid(draft) || busy) return;
    setBusy(true); setModalError('');
    try {
      apply(await remoteApi.saveConnection(connectionPayload({ ...draft, server: cleanAddressInput(draft.server).address })));
      setDraft(null);
    } catch (err) {
      setModalError(apiText(err, "The settings couldn't be saved. Try again."));
      void qc.invalidateQueries({ queryKey: ['remote-access-config'] });
    } finally {
      setBusy(false);
    }
  };
  const remove = async (server: string) => {
    setBusy(true); setError('');
    try { apply(await remoteApi.deleteConnection(server)); }
    catch (err) { setError(apiText(err, "The settings couldn't be deleted. Try again.")); }
    finally { setBusy(false); }
  };

  return (
    <div className={featureCard} data-testid="connection-settings">
      <div className="flex flex-wrap items-start gap-3.5 p-4 sm:p-5">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-netbird/10 text-netbird"><MonitorCog size={20} /></div>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-nb-gray-100">Connection Settings</h3>
          <p className="mt-0.5 text-[0.82rem] text-nb-gray-400">Bookmark, screen size and sign-in details for specific servers.</p>
        </div>
        <Button variant="primary" size="xs" onClick={() => openEditor(connectionDraft())}><Plus size={14} /> Add Server</Button>
      </div>
      {servers.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-t border-nb-gray-900 text-left text-xs text-nb-gray-400">
                {['Server', 'Resolution', 'User Name', 'Domain'].map((h) => <th key={h} className={`${cell} font-medium`}>{h}</th>)}
                <th className={cell} aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {servers.map((server) => (
                <ConnectionRow key={server} server={server} settings={connections[server]} busy={busy}
                  onEdit={() => openEditor(connectionDraft(server, connections[server]))} onDelete={() => void remove(server)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {error && <p role="alert" className="border-t border-nb-gray-900 px-4 py-3 sm:px-5 text-sm text-red-500 break-words">{error}</p>}

      {draft && (
        <SettingsModal title="Connection Settings" icon={<MonitorCog size={18} />} busy={busy} onClose={() => setDraft(null)} testId="connection-settings-editor"
          footer={(
            <>
              <Button variant="secondary" type="button" onClick={() => setDraft(null)} disabled={busy}>Cancel</Button>
              <Button variant="primary" type="submit" form={FORM_ID} disabled={!connectionValid(draft) || busy}>{busy ? 'Saving...' : 'Save'}</Button>
            </>
          )}>
          <form id={FORM_ID} onSubmit={(e) => void save(e)} className="flex flex-col gap-4">
            <FormField label="Server" help="The IP address or host name, as users type it.">
              <Input aria-label="Server" placeholder="10.0.0.5 or server.example.com" value={draft.server} onChange={(e) => patch({ server: e.target.value })} />
            </FormField>
            <div className="flex items-start justify-between gap-4">
              <FormField label="Show As Bookmark" help="A shortcut on the Remote Access page. Only users who can reach the server see it.">{null}</FormField>
              <ToggleSwitch size="small" checked={draft.bookmark} onCheckedChange={(bookmark) => patch({ bookmark })} aria-label="Show As Bookmark" />
            </div>
            {draft.bookmark && (
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <FormField label="Name"><Input aria-label="Bookmark Name" placeholder="CRM" maxLength={64} value={draft.bookmarkName} onChange={(e) => patch({ bookmarkName: e.target.value })} /></FormField>
                </div>
                <FormField label="Protocol">
                  <SelectDropdown options={PROTOCOL_OPTIONS} value={draft.protocol} onChange={(v) => patch({ protocol: v as TargetProtocol, port: String(DEFAULT_PORT[v as TargetProtocol]) })} />
                </FormField>
                <FormField label="Port">
                  <Input aria-label="Bookmark Port" inputMode="numeric" value={draft.port} aria-invalid={(!!draft.port && !validBookmarkPort(draft.port)) || undefined} onChange={(e) => patch({ port: digitsOnly(e.target.value) })} />
                </FormField>
              </div>
            )}
            <FormField label="RDP Resolution" help="Automatic follows the user's window. A fixed size is scaled to fit it. Phones always use their own size.">
              <SelectDropdown options={SIZE_OPTIONS} value={draft.size} onChange={(size) => patch({ size })} />
            </FormField>
            {draft.size === 'custom' && (
              <div className="grid grid-cols-2 gap-4">
                <FormField label="Width" help="640 to 7680, a multiple of 4.">
                  <Input aria-label="Width" inputMode="numeric" value={draft.width} aria-invalid={(!!draft.width && !validWidth(draft.width)) || undefined} onChange={(e) => patch({ width: digitsOnly(e.target.value) })} />
                </FormField>
                <FormField label="Height" help="480 to 4320, an even number.">
                  <Input aria-label="Height" inputMode="numeric" value={draft.height} aria-invalid={(!!draft.height && !validHeight(draft.height)) || undefined} onChange={(e) => patch({ height: digitsOnly(e.target.value) })} />
                </FormField>
              </div>
            )}
            <FormField label="User Name" help={USER_NAME_HELP[draft.userName]}>
              <SelectDropdown options={USER_NAME_OPTIONS} value={draft.userName} onChange={(v) => patch({ userName: v as UserNameMode })} />
            </FormField>
            {draft.userName === 'custom' && (
              <Input aria-label="Custom User Name" placeholder="User name" maxLength={256} value={draft.customUserName} onChange={(e) => patch({ customUserName: e.target.value })} />
            )}
            <FormField label="RDP Domain" help="Leave it empty when the server needs none.">
              <Input aria-label="RDP Domain" placeholder="CORP" maxLength={256} value={draft.domain} onChange={(e) => patch({ domain: e.target.value })} />
            </FormField>
            {modalError && <Callout variant="error">{modalError}</Callout>}
          </form>
        </SettingsModal>
      )}
    </div>
  );
}
