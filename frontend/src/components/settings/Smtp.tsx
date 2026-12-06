import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Input } from '@nb/components/Input';
import { FormField } from '@/components/access/AccessFormParts';
import { useSmtpConfig } from '@/lib/queries';
import { useSaveSmtp, useTestSmtp } from '@/lib/mutations';
import { smtpPayload } from '@/lib/settingsView';
import { CheckRow, Feedback, Intro, SecretInput, SettingsLoading, SettingsPanel, StatusDot } from './SettingsParts';

const SMTP_ENV_HINT = 'Managed by SMTP_* environment variables - edit them in your deployment config, not here.';

export function Smtp() {
  const { data, isLoading } = useSmtpConfig();
  const save = useSaveSmtp();
  const test = useTestSmtp();
  const [enabled, setEnabled] = useState(false);
  const [host, setHost] = useState('');
  const [port, setPort] = useState('587');
  const [secure, setSecure] = useState(false);
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [from, setFrom] = useState('');
  const [complianceEmail, setComplianceEmail] = useState(true);
  const [signInEmail, setSignInEmail] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [testMsg, setTestMsg] = useState('');

  useEffect(() => {
    if (data) {
      setEnabled(data.enabled);
      setHost(data.host || '');
      setPort(String(data.port || 587));
      setSecure(!!data.secure);
      setUser(data.user || '');
      setFrom(data.from || '');
      setComplianceEmail(data.complianceBlockedEmail !== false);
      setSignInEmail(data.signInEmail === true);
    }
  }, [data]);

  const envManaged = !!data?.envManaged;
  const payload = () => smtpPayload({ enabled, host, port, secure, user, from, pass, complianceBlockedEmail: complianceEmail, signInEmail });
  const onSave = async () => {
    setError(''); setTestMsg('');
    try { await save.mutateAsync(payload()); setPass(''); setShowPass(false); setSaved(true); setTimeout(() => setSaved(false), 2000); }
    catch (e) { setError((e as Error).message || 'Failed to save'); }
  };
  const onTest = async () => {
    setError(''); setTestMsg('');
    try {
      if (!envManaged) { await save.mutateAsync(payload()); setPass(''); setShowPass(false); }
      const r = await test.mutateAsync(testTo.trim() || undefined);
      setTestMsg(r.ok ? '✅ Test email sent.' : `❌ ${r.error || 'Failed to send'}`);
    } catch (e) { setError((e as Error).message || 'Test failed'); }
  };

  if (isLoading) return <SettingsLoading />;
  return (
    <div className="max-w-xl">
      <Intro>
        Send email to users - so a requester learns when their access is <b>approved</b>, <b>denied</b>, or <b>ends</b>, and anyone
        given temporary access gets a heads-up. The password is stored on the server and never shown again.
      </Intro>
      {envManaged && <Callout className="mb-4">{SMTP_ENV_HINT}</Callout>}
      <SettingsPanel className="flex flex-col gap-5 p-5 sm:p-6">
        <CheckRow boxed checked={enabled} disabled={envManaged} onChange={setEnabled}
          title="Enable Email Notifications" help="Master switch - when off, no emails are sent." />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <FormField label="SMTP Host">
              <Input value={host} onChange={(e) => setHost(e.target.value)} placeholder="smtp.example.com" disabled={envManaged} />
            </FormField>
          </div>
          <FormField label="Port">
            <Input value={port} onChange={(e) => setPort(e.target.value.replace(/[^0-9]/g, ''))} placeholder="587" disabled={envManaged} />
          </FormField>
        </div>

        <CheckRow checked={secure} disabled={envManaged} onChange={setSecure}
          title="Use Implicit TLS (Port 465)" help="Leave off for STARTTLS on port 587 (the common case)." />

        <FormField label="Username" help="Usually the full email address of the sending account. Leave blank for an unauthenticated relay.">
          <Input value={user} onChange={(e) => setUser(e.target.value)} placeholder="notifier@example.com" autoComplete="off" disabled={envManaged} />
        </FormField>

        <FormField label="Password" help={envManaged ? SMTP_ENV_HINT : data?.hasPass ? 'A password is configured. Leave blank to keep it, or enter a new one to replace it.' : 'The SMTP account password or app password.'}>
          <SecretInput
            value={pass}
            onChange={setPass}
            locked={envManaged}
            revealed={showPass}
            onRevealedChange={setShowPass}
            placeholder={envManaged ? '•••••••••••• (from environment)' : data?.hasPass ? '•••••••••••• (configured)' : 'app password...'}
          />
        </FormField>

        <FormField label="From Address" help="The sender shown to recipients. Defaults to the username. e.g. NetBird Control <notifier@example.com>">
          <Input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="NetBird Control <notifier@example.com>" disabled={envManaged} />
        </FormField>

        <CheckRow checked={complianceEmail} onChange={setComplianceEmail}
          title="Email Owners When A Device Is Blocked By Compliance"
          help="Sent only when a login happens right now (a new login or a new device enrolling) and gets blocked - never for devices that were already blocked. Includes the reason and a Request Access link." />

        <CheckRow checked={signInEmail} onChange={setSignInEmail}
          title="Email Users When They Sign In To NetBird"
          help="Sent when a user signs in on a device or adds a new one - not when a device reconnects. Shows the device, location, IP address and time, so a user can spot a sign-in that wasn't theirs." />

        <div className="rounded-md border border-dashed border-nb-gray-800 px-3.5 py-3 flex flex-col gap-3">
          <FormField label="Send a Test Email" help="Leave blank to send it to your own address.">
            <Input value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="you@example.com" />
          </FormField>
          <div>
            <Button variant="secondary" onClick={onTest} disabled={test.isPending || save.isPending || !data || !host.trim()}>
              <Send size={14} /> {test.isPending ? 'Sending...' : 'Send Test'}
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="primary" onClick={onSave} disabled={save.isPending || !data}>{save.isPending ? 'Saving...' : 'Save'}</Button>
          <Feedback saved={saved} info={testMsg} error={error} />
          <StatusDot on={!!data?.enabled && !!data?.host}>{data?.enabled && data?.host ? 'Configured' : 'Not configured'}</StatusDot>
        </div>
      </SettingsPanel>
    </div>
  );
}
