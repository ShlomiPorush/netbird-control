import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle, Archive, DatabaseBackup, Download, HardDrive, KeyRound, Lock, Play, RefreshCw, RotateCcw, ShieldCheck, Upload,
} from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { FormField } from '@/components/access/AccessFormParts';
import { useConfirm } from '@/contexts/ConfirmContext';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatTimestamp } from '@/lib/logfmt';
import {
  useRestoreInternalBackup, useRunInternalBackup, useSaveInternalBackupConfig, useSetBackupPassphrase, useUploadInternalBackup,
} from '@/lib/mutations';
import { useInternalBackup } from '@/lib/queries';
import {
  exportResultText, fmtBytes, importConfirmText, importResultText, passphraseError, passphraseResultText, restoreResultText,
} from '@/lib/settingsView';
import { SettingsModal, SettingsPanel, SubPanel, ToggleRow } from './SettingsParts';

type Tone = 'green' | 'amber' | 'gray';
type RestoreTarget = { name: string } | { bytes: ArrayBuffer; fileName: string };

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, '0')}:00` }));
const DIVIDER = 'border-t border-nb-gray-900 pt-5 flex flex-col gap-3';

function CardHeader({ icon, title, description }: { icon: ReactNode; title: string; description: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-nb-gray-900 text-nb-gray-300">{icon}</div>
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-nb-gray-100">{title}</h2>
        <p className="text-[0.8rem] text-nb-gray-400 mt-0.5">{description}</p>
      </div>
    </div>
  );
}

function SectionHead({ title, help }: { title: ReactNode; help?: ReactNode }) {
  return (
    <div className="min-w-0">
      <h3 className="text-sm font-medium text-nb-gray-100">{title}</h3>
      {help && <p className="text-[0.75rem] text-nb-gray-400 mt-0.5">{help}</p>}
    </div>
  );
}

function Dot({ tone }: { tone: Tone }) {
  return <span className={cn('h-2 w-2 rounded-full shrink-0', tone === 'green' ? 'bg-green-500' : tone === 'amber' ? 'bg-amber-500' : 'bg-nb-gray-600')} />;
}

function StatusChip({ icon, label, tone, value }: { icon: ReactNode; label: string; tone: Tone; value: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-md border border-nb-gray-900 bg-nb-gray-930/40 px-3 py-2.5 min-w-0">
      <span className="mt-0.5 text-nb-gray-500 shrink-0">{icon}</span>
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-sm font-medium text-nb-gray-200"><Dot tone={tone} /> {label}</div>
        <p className="text-xs text-nb-gray-400 mt-0.5 break-all">{value}</p>
      </div>
    </div>
  );
}

function Feedback({ msg, err }: { msg?: string; err?: string }) {
  if (err) return <p className="text-sm text-red-500 break-words">{err}</p>;
  if (!msg) return null;
  return (
    <Callout variant="success" icon={<DatabaseBackup size={16} className="shrink-0 relative top-[2px]" />}>{msg}</Callout>
  );
}

function PassphraseInput({ value, onChange, placeholder, autoFocus }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean }) {
  return <Input type="password" autoComplete="new-password" placeholder={placeholder} value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />;
}

function PlaintextExportCard({ reading, setReading }: { reading: boolean; setReading: (v: boolean) => void }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const onExport = async () => {
    setErr(''); setMsg('');
    try {
      const data = await api.get<{ settings: Record<string, string>; tables?: Record<string, unknown[]> }>('/api/settings-export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `netbird-companion-settings-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setMsg(exportResultText(data));
    } catch (e) { setErr('Export failed: ' + (e as Error).message); }
  };

  const onImportFile = async (file: File) => {
    setErr(''); setMsg('');
    setReading(true);
    try {
      const parsed = JSON.parse(await file.text());
      const count = parsed && parsed.settings ? Object.keys(parsed.settings).length : 0;
      const hasTables = !!(parsed && parsed.tables && typeof parsed.tables === 'object');
      if (!mounted.current) return;
      const ok = await confirm({ title: 'Restore Settings Backup', message: importConfirmText(count, hasTables, file.name), confirmText: 'Restore' });
      if (ok) {
        const result = await api.post<Parameters<typeof importResultText>[0]>('/api/settings-import', parsed);
        qc.invalidateQueries();
        setMsg(importResultText(result));
      }
    } catch (e) {
      setErr('Import failed: ' + (e as Error).message);
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="max-w-2xl">
      <h2 className="text-base font-semibold text-nb-gray-100 mb-1">Settings Export (Secret-Free)</h2>
      <p className="text-nb-gray-400 text-sm mb-3">
        Download the whole app configuration (all Settings tabs) as a JSON file, or restore one.
        Secrets - the NetBird API token, webhook token, Telegram bot token, SMTP password and
        automation source credentials - are <b>never included</b> in a backup and never overwritten
        by a restore. This tier is <b>safe to share</b>. Both actions are audited.
      </p>
      <p className="text-nb-gray-400 text-sm mb-5">
        The backup also includes app configuration stored in tables, across all tenants: Event
        Filtering rules, Blocklist, Automations (without source credentials), Recurring Access,
        Access Profiles and per-network defaults, Network Grants, Templates and Cleanup Ignores.
        Restoring <b>replaces</b> those sections with the file's rows. History and runtime state
        (events, audit log, access grants, automation run history) are never exported.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={onExport}><Download size={15} /> Export Settings</Button>
        <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={reading}><Upload size={15} /> Restore From File</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void onImportFile(f); }} />
      </div>
      {msg && <p className="mt-3 text-sm text-green-500">{msg}</p>}
      {err && <p className="mt-3 text-sm text-red-500 break-words">{err}</p>}
    </div>
  );
}

function RestoreModal({ target, onClose, onDone }: { target: RestoreTarget; onClose: () => void; onDone: (text: string) => void }) {
  const restore = useRestoreInternalBackup();
  const upload = useUploadInternalBackup();
  const [state, setState] = useState({ pass: '', error: '' });
  const busy = restore.isPending || upload.isPending;
  const fileName = 'name' in target ? target.name : target.fileName;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !state.pass) return;
    const passphrase = state.pass;
    setState((s) => ({ ...s, error: '' }));
    try {
      const result = 'name' in target
        ? await restore.mutateAsync({ name: target.name, passphrase })
        : await upload.mutateAsync({ bytes: target.bytes, passphrase });
      onDone(restoreResultText(result));
    } catch (err) {
      setState((s) => ({ ...s, error: (err as Error).message }));
    }
  };

  return (
    <SettingsModal
      title="Restore Encrypted Backup"
      description={<span className="break-all">{fileName}</span>}
      icon={<ShieldCheck size={18} />}
      busy={busy}
      onClose={onClose}
      testId="backup-restore-modal"
      footer={(
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" type="submit" form="backup-restore-form" disabled={busy || state.pass.length < 1}>
            {busy ? 'Restoring...' : 'Restore Everything'}
          </Button>
        </>
      )}
    >
      <form id="backup-restore-form" onSubmit={submit} className="flex flex-col gap-4">
        <Callout variant="warning" icon={<AlertTriangle size={16} className="shrink-0 relative top-[2px]" />}>
          This replaces <b>ALL settings</b> - including every API token, webhook token, Telegram bot
          token, SMTP password and automation source credential - and <b>ALL configuration sections
          across all tenants</b>. The app reloads immediately with the restored configuration. This
          cannot be undone.
        </Callout>
        <FormField label="Backup Passphrase" help="Only this passphrase can open the file - the server itself cannot decrypt it.">
          <PassphraseInput value={state.pass} onChange={(pass) => setState((s) => ({ ...s, pass }))} autoFocus
            placeholder="Enter the passphrase this backup was encrypted with" />
        </FormField>
        {state.error && <Callout variant="error">{state.error}</Callout>}
      </form>
    </SettingsModal>
  );
}

function PassphraseModal({ mode, onClose, onDone }: { mode: 'change' | 'reset'; onClose: () => void; onDone: (text: string) => void }) {
  const setPass = useSetBackupPassphrase();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const reset = mode === 'reset';
  const busy = setPass.isPending;
  const formId = `backup-passphrase-${mode}`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const problem = passphraseError({ next, confirm: again, current: cur, needCurrent: !reset });
    setError(problem);
    if (problem) return;
    try {
      const r = await setPass.mutateAsync({ passphrase: next, currentPassphrase: reset ? undefined : cur, reset });
      onDone(passphraseResultText(r.mode));
    } catch (err) { setError((err as Error).message); }
  };

  return (
    <SettingsModal
      title={reset ? 'Reset Passphrase' : 'Change Passphrase'}
      icon={reset ? <RefreshCw size={18} /> : <KeyRound size={18} />}
      busy={busy}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      testId={formId}
      footer={(
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant={reset ? 'danger' : 'primary'} type="submit" form={formId} disabled={busy}>
            {reset ? (busy ? 'Resetting...' : 'Reset Passphrase') : (busy ? 'Changing...' : 'Change')}
          </Button>
        </>
      )}
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4">
        {reset ? (
          <Callout variant="warning" icon={<AlertTriangle size={16} className="shrink-0 relative top-[2px]" />}>
            This generates a brand-new encryption keypair. Existing backup files stay readable
            <b> only</b> with their old passphrase - the new passphrase cannot open them. New
            backups will use the new key.
          </Callout>
        ) : (
          <FormField label="Current Passphrase">
            <PassphraseInput value={cur} onChange={setCur} placeholder="Current passphrase" autoFocus />
          </FormField>
        )}
        <FormField label="New Passphrase" help="Minimum 12 characters.">
          <PassphraseInput value={next} onChange={setNext} placeholder="Min 12 characters" autoFocus={reset} />
        </FormField>
        <FormField label="Confirm New Passphrase">
          <PassphraseInput value={again} onChange={setAgain} placeholder="Re-enter new passphrase" />
        </FormField>
        {error && <Callout variant="error">{error}</Callout>}
      </form>
    </SettingsModal>
  );
}

function SetPassphraseForm({ onDone }: { onDone: (text: string) => void }) {
  const setPass = useSetBackupPassphrase();
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (setPass.isPending) return;
    const problem = passphraseError({ next, confirm: again, current: '', needCurrent: false });
    setError(problem);
    if (problem) return;
    try {
      const r = await setPass.mutateAsync({ passphrase: next, reset: false });
      setNext(''); setAgain('');
      onDone(passphraseResultText(r.mode));
    } catch (err) { setError((err as Error).message); }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="New Passphrase">
          <PassphraseInput value={next} onChange={setNext} placeholder="Min 12 characters" />
        </FormField>
        <FormField label="Confirm Passphrase">
          <PassphraseInput value={again} onChange={setAgain} placeholder="Re-enter passphrase" />
        </FormField>
      </div>
      <div>
        <Button variant="primary" type="submit" disabled={setPass.isPending}>
          <KeyRound size={15} /> Set Passphrase
        </Button>
      </div>
      <Feedback err={error} />
    </form>
  );
}

function BackupFiles({ files, disabled, onRestore }: { files: { name: string; size: number; at: string }[]; disabled: boolean; onRestore: (name: string) => void }) {
  const onDownload = (name: string) => {
    const a = document.createElement('a');
    a.href = `/api/internal-backup/download/${encodeURIComponent(name)}`;
    a.download = name;
    a.click();
  };
  return (
    <div className="overflow-auto rounded-md border border-nb-gray-900" data-testid="backup-files">
      <table className="w-full min-w-[560px] table-fixed text-sm">
        <thead className="bg-nb-gray-930">
          <tr className="text-left text-xs text-nb-gray-400 border-b border-nb-gray-900">
            <th className="px-3 py-2 font-medium">Name</th>
            <th className="px-3 py-2 font-medium w-[190px]">Created</th>
            <th className="px-3 py-2 font-medium w-[100px]">Size</th>
            <th className="px-3 py-2 font-medium w-[170px] text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {files.map((f) => (
            <tr key={f.name} className="border-t border-nb-gray-900 first:border-t-0">
              <td className="px-3 py-2">
                <span className="block truncate font-mono text-xs text-nb-gray-300" title={f.name}>{f.name}</span>
              </td>
              <td className="px-3 py-2 whitespace-nowrap text-nb-gray-400">{formatTimestamp(f.at)}</td>
              <td className="px-3 py-2 whitespace-nowrap text-nb-gray-400">{fmtBytes(f.size)}</td>
              <td className="px-3 py-2">
                <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                  <Button variant="secondary" size="xs" className="!px-2.5" title="Download" aria-label={`Download ${f.name}`} onClick={() => onDownload(f.name)}>
                    <Download size={14} />
                  </Button>
                  <Button variant="secondary" size="xs" onClick={() => onRestore(f.name)} disabled={disabled}>
                    <RotateCcw size={14} /> Restore
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InternalBackupCard({ reading, setReading }: { reading: boolean; setReading: (v: boolean) => void }) {
  const { data: status } = useInternalBackup();
  const saveCfg = useSaveInternalBackupConfig();
  const runBackup = useRunInternalBackup();
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [pMsg, setPMsg] = useState('');
  const [passModal, setPassModal] = useState<'change' | 'reset' | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<RestoreTarget | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [hour, setHour] = useState(3);
  const [keep, setKeep] = useState(14);
  const uploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (status?.config) { setEnabled(status.config.enabled); setHour(status.config.hour); setKeep(status.config.keep); }
  }, [status?.config]);

  const keyConfigured = !!status?.keyConfigured;
  const dirOk = !!status?.dirOk;

  const openPassModal = (m: 'change' | 'reset') => { setPMsg(''); setPassModal(m); };
  const openRestore = (target: RestoreTarget) => { setErr(''); setMsg(''); setRestoreTarget(target); };

  const onSaveSchedule = async () => {
    setErr(''); setMsg('');
    try { await saveCfg.mutateAsync({ enabled, hour, keep }); setMsg('Schedule saved.'); }
    catch (e) { setErr((e as Error).message); }
  };

  const onRunNow = async () => {
    setErr(''); setMsg('');
    try { const r = await runBackup.mutateAsync(); setMsg(`Backup created: ${r.file} (${fmtBytes(r.size)}).`); }
    catch (e) { setErr((e as Error).message); }
  };

  const onUploadFile = async (file: File) => {
    setErr(''); setMsg('');
    setReading(true);
    try { openRestore({ bytes: await file.arrayBuffer(), fileName: file.name }); }
    catch (e) { setErr('Could not read the file: ' + (e as Error).message); }
    finally {
      setReading(false);
      if (uploadRef.current) uploadRef.current.value = '';
    }
  };

  return (
    <SettingsPanel className="max-w-4xl mt-8 flex flex-col gap-5">
      <CardHeader
        icon={<Lock size={16} />}
        title="Internal Encrypted Backup"
        description="Complete backups including every secret - envelope-encrypted so only your passphrase can open them; the server itself cannot."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <StatusChip icon={<HardDrive size={16} />} label="Backup Folder" tone={dirOk ? 'green' : 'amber'}
          value={<><code>{status?.dir || '/backup'}</code> - {dirOk ? 'Writable' : 'Not found or not writable'}</>} />
        <StatusChip icon={<KeyRound size={16} />} label="Encryption Key" tone={keyConfigured ? 'green' : 'amber'}
          value={keyConfigured ? 'Configured' : 'Not Set'} />
      </div>

      {(!dirOk || !keyConfigured) && (
        <Callout variant="warning" icon={<AlertTriangle size={16} className="shrink-0 relative top-[2px]" />}>
          To enable scheduled backups: map <code>BACKUP_DIR</code> to persistent storage
          {!dirOk ? ' (the folder must exist and be writable)' : ''}
          {!keyConfigured ? ' and set an encryption passphrase below' : ''}.
        </Callout>
      )}

      <section className={DIVIDER}>
        <SectionHead title="Encryption Passphrase" help="Never stored - it exists only in your head. Losing it makes existing backups unreadable." />
        {keyConfigured ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-4 flex-wrap">
              <Button variant="secondary" onClick={() => openPassModal('change')} disabled={reading}>
                <KeyRound size={15} /> Change Passphrase
              </Button>
              <Button variant="danger-text" size="xs" onClick={() => openPassModal('reset')} disabled={reading}>
                <RefreshCw size={14} /> Reset (Forgot Current)
              </Button>
            </div>
            <Feedback msg={pMsg} />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <SetPassphraseForm onDone={setPMsg} />
            <Feedback msg={pMsg} />
          </div>
        )}
      </section>

      {keyConfigured && (
        <section className={cn(DIVIDER, 'gap-4')}>
          <ToggleRow title="Daily Backup" help="Writes an encrypted backup to the folder every day and prunes old files."
            checked={enabled} onChange={setEnabled} />
          <SubPanel disabled={!enabled}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Hour">
                <SelectDropdown value={String(hour)} onChange={(v) => setHour(Number(v))} showSearch options={HOUR_OPTIONS} disabled={!enabled} />
              </FormField>
              <FormField label="Keep Last" help="files">
                <Input type="number" min={1} max={90} value={keep} disabled={!enabled} onChange={(e) => setKeep(Number(e.target.value))} />
              </FormField>
            </div>
          </SubPanel>
          <div>
            <Button variant="primary" onClick={onSaveSchedule} disabled={saveCfg.isPending}>
              {saveCfg.isPending ? 'Saving...' : 'Save Schedule'}
            </Button>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <Button variant="secondary" onClick={onRunNow} disabled={runBackup.isPending || !dirOk}>
              <Play size={15} /> {runBackup.isPending ? 'Backing Up...' : 'Backup Now'}
            </Button>
            <HelpText className="mb-0">Creates one encrypted backup immediately, outside the schedule.</HelpText>
          </div>
        </section>
      )}

      {keyConfigured && (
        <section className={DIVIDER}>
          <SectionHead title="Backup Files" help="Encrypted .nbbackup files in the backup folder, newest first." />
          {status?.files?.length ? (
            <BackupFiles files={status.files} disabled={reading} onRestore={(name) => openRestore({ name })} />
          ) : (
            <div className="flex flex-col items-center gap-1.5 rounded-md border border-dashed border-nb-gray-800 px-4 py-8 text-center">
              <Archive size={24} className="text-nb-gray-500" />
              <div className="text-sm font-medium text-nb-gray-200">No Backups Yet</div>
              <div className="text-sm text-nb-gray-400">Run a backup or enable the daily schedule to create one.</div>
            </div>
          )}
        </section>
      )}

      <section className={DIVIDER}>
        <SectionHead title="Restore From an Uploaded File" help="Restore a .nbbackup file from another server - you will need the passphrase that encrypted it." />
        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="secondary" onClick={() => uploadRef.current?.click()} disabled={reading}>
            <Upload size={15} /> Choose File
          </Button>
          <HelpText className="mb-0">Accepts a .nbbackup file. You will be asked for its passphrase next.</HelpText>
          <input ref={uploadRef} type="file" accept=".nbbackup" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void onUploadFile(f); }} />
        </div>
      </section>

      <Feedback msg={msg} err={err} />

      {restoreTarget && (
        <RestoreModal target={restoreTarget} onClose={() => setRestoreTarget(null)}
          onDone={(text) => { setRestoreTarget(null); setMsg(text); }} />
      )}
      {passModal && (
        <PassphraseModal mode={passModal} onClose={() => setPassModal(null)}
          onDone={(text) => { setPassModal(null); setPMsg(text); }} />
      )}
    </SettingsPanel>
  );
}

export function BackupRestore() {
  const [reading, setReading] = useState(false);
  return (
    <div>
      <PlaintextExportCard reading={reading} setReading={setReading} />
      <InternalBackupCard reading={reading} setReading={setReading} />
    </div>
  );
}
