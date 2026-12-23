import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, ExternalLink, KeyRound, Plus, TriangleAlert } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Input } from '@nb/components/Input';
import { Textarea } from '@nb/components/Textarea';
import { FormField } from '@/components/access/AccessFormParts';
import { SmallBadge } from '@/components/access/AccessCells';
import { useConfirm } from '@/contexts/ConfirmContext';
import { ApiError } from '@/lib/api';
import { formatTimestamp } from '@/lib/logfmt';
import { apiKeysApi, type ApiKey } from '@/lib/remoteAccess';
import { expiryToSend, keyStatus, localDay, replaceDraft, type KeyDraft } from '@/lib/settingsView';
import { CheckRow, Intro, SettingsLoading, SettingsModal, ShownOnceValue } from './SettingsParts';

const SCOPE_NAMES: Record<string, string> = { 'remote-access:launch': 'Open Remote Sessions', 'remote-access:create-resource': 'Create Missing Resources', 'tenants:read': 'Read Tenants' };
const DEFAULT_SCOPES = ['remote-access:launch'];
const FORM_ID = 'api-key-form';

export function ApiKeys() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [draft, setDraft] = useState<KeyDraft | null>(null);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{ key: string; name: string; replaces?: ApiKey } | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const list = useQuery({ queryKey: ['api-keys'], queryFn: apiKeysApi.list });

  const create = useMutation({
    mutationFn: (d: KeyDraft) => apiKeysApi.create({ name: d.name.trim(), scopes: d.scopes, allowedIps: d.allowedIps, expiresAt: expiryToSend(d) }),
    gcTime: 0,
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['api-keys'] }); },
  });
  const revoke = useMutation({
    mutationFn: (id: number) => apiKeysApi.revoke(id),
    onSettled: () => qc.invalidateQueries({ queryKey: ['api-keys'] }),
  });

  if (list.isLoading) return <SettingsLoading />;
  if (!list.data) return <Callout variant="error">The API keys could not be loaded.</Callout>;
  const { keys, scopes, trustProxy } = list.data;

  const open = (d?: Partial<KeyDraft>) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setError('');
    setDraft({ name: '', scopes: scopes.map((s) => s.id).filter((id) => DEFAULT_SCOPES.includes(id)), allowedIps: '', expiresAt: '', ...d });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft || create.isPending) return;
    const d = draft;
    setError('');
    create.mutateAsync(d).then(
      (out) => {
        setDraft(null);
        setCreated({ key: out.key, name: out.apiKey.name, replaces: d.replaces });
        create.reset();
      },
      (err) => setError(err instanceof ApiError ? err.message : "The key couldn't be created. Try again."),
    );
  };
  const askRevoke = async (k: ApiKey) => {
    const ok = await confirm({
      title: 'Revoke This Key?',
      message: `"${k.name}" stops working at once, including connection links it made that were not opened yet. Sessions already open stay open.`,
      confirmText: 'Revoke', danger: true,
    });
    if (ok) revoke.mutate(k.id, { onError: (e) => void confirm({ title: 'Failed To Revoke', message: e instanceof ApiError ? e.message : 'Try again.', confirmText: 'OK' }) });
  };

  return (
    <div className="max-w-3xl">
      <a href="/api/docs" target="_blank" rel="noopener noreferrer"
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-netbird hover:underline">
        <BookOpen size={15} /> API Documentation <ExternalLink size={13} />
      </a>
      <Intro>
        Keys let another system, such as the customer file, call the NetBird Control API. Each key can do only what its permissions allow.
        Creating and revoking a key, every connection link a key makes or that is opened, and every time a key reads the tenants, are recorded in the audit log.
        The key is shown once when you create it, so store it in that system's secret store.
      </Intro>

      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="text-base font-semibold text-nb-gray-100">Keys</h2>
        <Button variant="primary" size="xs" onClick={() => open()} disabled={revoke.isPending}><Plus size={15} /> Create Key</Button>
      </div>

      {keys.length === 0 ? (
        <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-nb-gray-800 px-4 py-10 text-center">
          <KeyRound size={22} className="text-nb-gray-500" />
          <div className="text-sm font-medium text-nb-gray-200">No API Keys Yet</div>
          <div className="text-sm text-nb-gray-400">Create a key for each system that calls the API.</div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {keys.map((k) => {
            const st = keyStatus(k);
            return (
              <div key={k.id} className="rounded-lg border border-nb-gray-900 bg-nb-gray-940/40 p-4 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-nb-gray-100 break-all">{k.name}</span>
                  <code className="text-[0.75rem] text-nb-gray-400">{k.prefix}...</code>
                  <SmallBadge variant={st.tone}>{st.label}</SmallBadge>
                  {!k.revokedAt && (
                    <div className="ml-auto flex gap-2">
                      <Button variant="secondary" size="xs" onClick={() => open(replaceDraft(k))} disabled={revoke.isPending}>Replace</Button>
                      <Button variant="danger-outline" size="xs" onClick={() => void askRevoke(k)} disabled={revoke.isPending}>Revoke</Button>
                    </div>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-[0.8rem] text-nb-gray-400 min-w-0">
                  <span>Permissions: {k.scopes.map((s) => SCOPE_NAMES[s] || s).join(', ')}</span>
                  <span className="break-words">Allowed From: {k.allowedIps.length ? k.allowedIps.join(', ') : 'Any address'}</span>
                  <span>Created: {formatTimestamp(k.createdAt)}{k.createdBy ? ` by ${k.createdBy}` : ''}</span>
                  <span>Last Used: {k.lastUsedAt ? `${formatTimestamp(k.lastUsedAt)}${k.lastUsedIp ? ` from ${k.lastUsedIp}` : ''}` : 'Never'}</span>
                  <span>Expires: {k.expiresAt ? formatTimestamp(k.expiresAt) : 'Never'}</span>
                  {k.revokedAt && <span>Revoked: {formatTimestamp(k.revokedAt)}{k.revokedBy ? ` by ${k.revokedBy}` : ''}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {draft && (
        <SettingsModal
          title={draft.replaces ? 'Replace API Key' : 'Create API Key'}
          description={draft.replaces ? `A new key with the same settings. "${draft.replaces.name}" keeps working until you revoke it, so you can move the other system to the new key first.` : undefined}
          icon={<KeyRound size={18} />}
          busy={create.isPending}
          onClose={() => setDraft(null)}
          returnFocus={opener}
          testId="api-key-modal"
          footer={(
            <>
              <Button variant="secondary" type="button" onClick={() => setDraft(null)} disabled={create.isPending}>Cancel</Button>
              <Button variant="primary" type="submit" form={FORM_ID} disabled={create.isPending || !draft.name.trim() || !draft.scopes.length}>
                {create.isPending ? 'Creating...' : draft.replaces ? 'Create New Key' : 'Create Key'}
              </Button>
            </>
          )}
        >
          <form id={FORM_ID} onSubmit={submit} className="flex flex-col gap-4">
            <FormField label="Name" help="Which system uses this key, for example Customer File.">
              <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={80} autoFocus required />
            </FormField>
            <FormField label="Permissions">
              <div className="flex flex-col gap-3">
                {scopes.map((s) => (
                  <CheckRow key={s.id} checked={draft.scopes.includes(s.id)}
                    onChange={(v) => setDraft({ ...draft, scopes: v ? [...draft.scopes, s.id] : draft.scopes.filter((x) => x !== s.id) })}
                    title={SCOPE_NAMES[s.id] || s.id} help={s.label} />
                ))}
              </div>
            </FormField>
            <FormField label="Allowed Addresses (Optional)"
              help={<>IP addresses or ranges (CIDR) the key may be used from, one per line. Empty: any address.
                {!trustProxy && <> Behind a reverse proxy, set TRUST_PROXY first, or every call seems to come from the proxy.</>}</>}>
              <Textarea value={draft.allowedIps} onChange={(e) => setDraft({ ...draft, allowedIps: e.target.value })} rows={2} placeholder="203.0.113.10" spellCheck={false} />
            </FormField>
            <FormField label="Expires (Optional)" help="The key stops working at the end of this day. Empty: it never expires.">
              <Input type="date" value={draft.expiresAt} onChange={(e) => setDraft({ ...draft, expiresAt: e.target.value, expiryTouched: true })} min={localDay(new Date())} />
            </FormField>
            {error && <Callout variant="error">{error}</Callout>}
          </form>
        </SettingsModal>
      )}

      {created && (
        <SettingsModal
          title="Copy The New Key"
          icon={<KeyRound size={18} />}
          onClose={() => setCreated(null)}
          keepOnOutsideClick
          returnFocus={opener}
          testId="api-key-created"
          footer={<Button variant="primary" onClick={() => setCreated(null)}>Done</Button>}
        >
          <Callout variant="warning" icon={<TriangleAlert size={16} className="shrink-0 relative top-[2px]" />}>
            This is the only time the key for "{created.name}" is shown. Store it in the other system's secret store, not in its code or settings files.
          </Callout>
          {created.replaces && (
            <p className="text-sm text-nb-gray-300">
              Put the new key in the other system, then revoke the old key "{created.replaces.name}" in the list.
            </p>
          )}
          <ShownOnceValue value={created.key} copyLabel="Copy Key" />
        </SettingsModal>
      )}
    </div>
  );
}
