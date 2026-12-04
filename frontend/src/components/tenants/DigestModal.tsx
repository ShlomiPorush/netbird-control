import { useEffect, useState } from 'react';
import { Loader2, Mail, Send, X } from 'lucide-react';
import Button from '@nb/components/Button';
import FancyToggleSwitch from '@nb/components/FancyToggleSwitch';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { Label } from '@nb/components/Label';
import { Modal, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { useEditorConfirm } from '@/components/proxy/EditorConfirm';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { addDigestEmail, canSendDigest, digestSendText, hasUnsavedDigestChanges } from '@/lib/mspTenants';
import { useSaveMspDigest, useSendMspDigest } from '@/lib/mutations';
import { useMspDigest } from '@/lib/queries';
import type { MspDigestConfig } from '@/lib/types';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_OPTIONS = WEEKDAYS.map((label, i) => ({ label, value: String(i) }));
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({ label: `${String(h).padStart(2, '0')}:00`, value: String(h) }));

export function DigestModal({ onClose }: { onClose: () => void }) {
  const digest = useMspDigest(true);
  const latest = digest.data;
  const save = useSaveMspDigest();
  const send = useSendMspDigest();
  const { ask, dialog } = useEditorConfirm();
  const [edited, setEdited] = useState<MspDigestConfig | null>(null);
  const form = edited ?? latest ?? null;
  const [emailDraft, setEmailDraft] = useState('');
  const [emailError, setEmailError] = useState('');
  const [error, setError] = useState('');
  const [savedNote, setSavedNote] = useState(false);
  const [sendMsg, setSendMsg] = useState('');

  useEffect(() => {
    if (!savedNote) return;
    const timer = setTimeout(() => setSavedNote(false), 2000);
    return () => clearTimeout(timer);
  }, [savedNote]);

  const busy = save.isPending || send.isPending;
  const digestState = { edited, latest, emailDraft, saving: save.isPending, fetching: digest.isFetching };
  const sendable = canSendDigest(digestState);

  const patch = (next: Partial<MspDigestConfig>) =>
    setEdited((current) => {
      const base = current ?? latest;
      return base ? { ...base, ...next } : current;
    });

  const addDraft = () => {
    if (!form) return;
    const out = addDigestEmail(form.emails, emailDraft);
    setEmailError(out.error);
    if (out.error) return;
    if (out.emails !== form.emails) patch({ emails: out.emails });
    setEmailDraft('');
  };

  const onSave = async () => {
    if (!form) return;
    setError('');
    setSendMsg('');
    try {
      await save.mutateAsync(form);
      setEdited(null);
      setSavedNote(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const onSend = async () => {
    const ok = await ask(
      { title: 'Send Digest Now?', message: 'Send the MSP digest immediately to the configured Telegram and emails.' },
      'Send',
    );
    if (!ok) return;
    setError('');
    setSendMsg('');
    try {
      setSendMsg(digestSendText(await send.mutateAsync()));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal open onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      <ModalContent maxWidthClass="max-w-xl" data-testid="msp-digest">
        <ModalHeader
          icon={<Mail size={18} />}
          title="Weekly Digest"
          description="A weekly summary of every tenant, sent to the main account's Telegram, emails or both."
          color="netbird"
        />
        <div className="px-8 pb-6">
          {!form && digest.error ? (
            <LoadErrorCallout
              error={digest.error}
              noun="the digest settings"
              onRetry={() => void digest.refetch()}
              retrying={digest.isFetching}
              testId="msp-digest-load"
              className=""
            />
          ) : !form ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-nb-gray-400">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : (
            <fieldset disabled={save.isPending} className="flex flex-col gap-5 min-w-0" data-testid="msp-digest-form">
              <FancyToggleSwitch
                value={form.enabled}
                onChange={(v) => patch({ enabled: v })}
                label="Enable Weekly Digest"
                helpText="Sends on the day and hour below, in the app's time zone. Off by default."
                disabled={save.isPending}
                data-testid="msp-digest-enabled"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="min-w-0">
                  <Label>Day</Label>
                  <SelectDropdown
                    value={String(form.day)}
                    onChange={(v) => patch({ day: Number(v) })}
                    options={DAY_OPTIONS}
                    disabled={save.isPending}
                  />
                </div>
                <div className="min-w-0">
                  <Label>Hour</Label>
                  <SelectDropdown
                    value={String(form.hour)}
                    onChange={(v) => patch({ hour: Number(v) })}
                    options={HOUR_OPTIONS}
                    disabled={save.isPending}
                  />
                </div>
              </div>
              <FancyToggleSwitch
                value={form.telegram}
                onChange={(v) => patch({ telegram: v })}
                label="Send To Telegram"
                helpText="Deliver the digest to the main account's Telegram."
                disabled={save.isPending}
                data-testid="msp-digest-telegram"
              />
              <div>
                <Label>Emails</Label>
                <HelpText>Recipients for the digest email. Type an address and press Enter to add it.</HelpText>
                {form.emails.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2" data-testid="msp-digest-emails">
                    {form.emails.map((email) => (
                      <button
                        type="button"
                        key={email}
                        onClick={() => patch({ emails: form.emails.filter((x) => x !== email) })}
                        aria-label={`Remove ${email}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-nb-gray-800/50 bg-nb-gray-900 px-2.5 py-1 text-[0.75rem] text-nb-gray-300 transition-colors hover:text-nb-gray-100 max-w-full"
                      >
                        <span className="truncate">{email}</span>
                        <X size={12} className="shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
                <Input
                  type="email"
                  value={emailDraft}
                  placeholder="ops@example.com"
                  error={emailError}
                  onChange={(e) => {
                    setEmailDraft(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addDraft();
                    }
                  }}
                  onBlur={addDraft}
                  data-testid="msp-digest-email-input"
                />
              </div>
              {savedNote && <p className="text-sm text-green-500" data-testid="msp-digest-saved">Saved</p>}
              {sendMsg && <p className="text-sm text-nb-gray-300" data-testid="msp-digest-sent">{sendMsg}</p>}
              {error && <p className="text-sm text-red-500" data-testid="msp-digest-error">{error}</p>}
            </fieldset>
          )}
        </div>
        <ModalFooter className="items-center">
          <div className="flex flex-wrap gap-3 w-full justify-end">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Close</Button>
            <Button
              variant="secondary"
              onClick={onSend}
              disabled={!sendable || busy}
              title={hasUnsavedDigestChanges(digestState) ? 'Save your changes first' : undefined}
              data-testid="msp-digest-send"
            >
              <Send size={14} /> {send.isPending ? 'Sending…' : 'Send Now'}
            </Button>
            <Button variant="primary" onClick={onSave} disabled={!form || busy} data-testid="msp-digest-save">
              {save.isPending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </ModalFooter>
        {dialog}
      </ModalContent>
    </Modal>
  );
}
