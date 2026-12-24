import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ShieldCheck, UserRound, X } from 'lucide-react';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Input } from '@nb/components/Input';
import { ToggleSwitch } from '@nb/components/ToggleSwitch';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { addRecipient, recipientsText, sameRecipients } from '@/lib/emailRecipients';
import { useSaveEmailNotifications } from '@/lib/mutations';
import { useEmailNotifications, useMspDigest, useMspStatus, useSecurityConfig } from '@/lib/queries';
import type { EmailNotifications as EmailNotificationsConfig, EmailRecipientList } from '@/lib/types';
import { Feedback, Intro, SettingsLoading, SettingsModal } from './SettingsParts';

const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const scheduleText = (day: number, hour: number) => `${WEEKDAYS[day] ?? ''} at ${String(hour).padStart(2, '0')}:00`;
const linkClass = 'text-netbird hover:underline';

const ALWAYS_SENT: { name: string; when: string; to: string }[] = [
  { name: 'Access Granted', when: 'A request is approved or an admin gives temporary access', to: 'The user' },
  { name: 'Access Ended', when: 'Temporary access expires or is revoked', to: 'The user' },
  { name: 'Request Denied', when: 'An approver denies an access request', to: 'The requester' },
  { name: 'Request Expired', when: 'Nobody decides on an access request in time', to: 'The requester' },
  { name: 'Device Approved', when: 'A compliance bypass is approved for a device', to: 'The device owner' },
  { name: 'Device Bypass Ended', when: 'A bypass expires or is removed, or a temporary device is deleted', to: 'The device owner' },
];

const SWITCHES: { key: 'complianceBlockedEmail' | 'autoBypassEmail' | 'signInEmail'; name: string; when: string; to: string }[] = [
  { key: 'complianceBlockedEmail', name: 'Device Blocked By Compliance', when: 'A new login is blocked right now, with the reason and a Request Access link', to: 'The device owner' },
  { key: 'autoBypassEmail', name: 'Device Approved Automatically', when: 'An Automatic EDR Bypass rule lets a blocked device in, with a request to reconnect', to: 'The device owner' },
  { key: 'signInEmail', name: 'New Sign-In', when: 'A user signs in or adds a device, not when a device reconnects', to: 'The user' },
];

interface AdminEmail {
  key: EmailRecipientList;
  name: string;
  when: string;
  off: boolean;
  featureTo: string;
  featurePage: string;
}

function NotificationGroup({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-nb-gray-900 bg-nb-gray-940/40 min-w-0">
      <header className="flex items-center gap-3 px-4 py-3.5 border-b border-nb-gray-900">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-netbird/10 text-netbird">{icon}</span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-nb-gray-100">{title}</h2>
          <p className="text-[0.8rem] text-nb-gray-400">{description}</p>
        </div>
      </header>
      <div className="divide-y divide-nb-gray-900">{children}</div>
    </section>
  );
}

function NotificationRow({ name, when, to, action, testId }: { name: string; when: ReactNode; to: ReactNode; action: ReactNode; testId: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_11rem]" data-testid={testId}>
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <div className="text-sm font-medium text-nb-gray-100">{name}</div>
        <div className="text-[0.78rem] text-nb-gray-400">{when}</div>
      </div>
      <div className="min-w-0 text-[0.82rem] text-nb-gray-300 break-words">{to}</div>
      <div className="flex items-center justify-end gap-2">{action}</div>
    </div>
  );
}

function RecipientsModal({ email, initial, onClose }: { email: AdminEmail; initial: string[]; onClose: () => void }) {
  const save = useSaveEmailNotifications();
  const [emails, setEmails] = useState(initial);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState('');
  const [error, setError] = useState('');

  const addDraft = () => {
    const out = addRecipient(emails, draft);
    setDraftError(out.error);
    if (out.error) return null;
    setEmails(out.emails);
    setDraft('');
    return out.emails;
  };

  const onSave = async () => {
    const next = addDraft();
    if (!next) return;
    setError('');
    try {
      await save.mutateAsync({ [email.key]: next });
      onClose();
    } catch (e) {
      setError((e as Error).message || 'Failed to save');
    }
  };

  const unchanged = sameRecipients(emails, initial) && !draft.trim();
  return (
    <SettingsModal
      title={`${email.name} Recipients`}
      description="Who gets this email."
      icon={<Mail size={18} />}
      busy={save.isPending}
      onClose={onClose}
      testId={`email-recipients-${email.key}`}
      footerNote={<Feedback error={error} />}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>Cancel</Button>
          <Button variant="primary" onClick={onSave} disabled={save.isPending || unchanged} data-testid="email-recipients-save">
            {save.isPending ? 'Saving...' : 'Save'}
          </Button>
        </>
      )}
    >
      {emails.length > 0 ? (
        <div className="flex flex-wrap gap-2" data-testid="email-recipients-list">
          {emails.map((address) => (
            <button
              type="button"
              key={address}
              onClick={() => setEmails(emails.filter((x) => x !== address))}
              aria-label={`Remove ${address}`}
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-nb-gray-800/50 bg-nb-gray-900 px-2.5 py-1 text-[0.75rem] text-nb-gray-300 transition-colors hover:text-nb-gray-100"
            >
              <span className="truncate">{address}</span>
              <X size={12} className="shrink-0" />
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-nb-gray-400">No recipients, so this email is not sent.</p>
      )}
      <Input
        type="email"
        value={draft}
        placeholder="Add an address and press Enter"
        aria-label="Email address"
        error={draftError}
        onChange={(e) => {
          setDraft(e.target.value);
          if (draftError) setDraftError('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            addDraft();
          }
        }}
        data-testid="email-recipients-input"
      />
      <p className="border-t border-dashed border-nb-gray-800 pt-3 text-[0.8rem] text-nb-gray-400">
        Only the recipients change here. Whether it is sent, when, and the Telegram copy are in{' '}
        <Link to={email.featureTo} className={linkClass} onClick={onClose}>{email.featurePage}</Link>.
      </p>
    </SettingsModal>
  );
}

function adminEmails(isMsp: boolean, netbirdCloud: boolean, security: ReturnType<typeof useSecurityConfig>['data'], digest: ReturnType<typeof useMspDigest>['data']): AdminEmail[] {
  const toSecurity = { featureTo: '/settings?tab=security', featurePage: 'Security' };
  const list: AdminEmail[] = [
    {
      key: 'reviewEmails',
      name: 'Weekly Access Review',
      when: security ? `Everything currently open, ${scheduleText(security.reviewDay, security.reviewHour)}` : 'Everything currently open, once a week',
      off: security?.reviewEnabled === false,
      ...toSecurity,
    },
    {
      key: 'cloudStatusEmails',
      name: 'NetBird Cloud Incidents',
      when: netbirdCloud ? 'An incident on status.netbird.io opens or closes' : 'Only for accounts on NetBird Cloud',
      off: !netbirdCloud || security?.cloudStatusEnabled === false || security?.cloudStatusAlerts === false,
      ...toSecurity,
    },
    {
      key: 'overlapEmails',
      name: 'Address Overlaps',
      when: 'An address is used in more than one network',
      off: security?.overlapAlerts === false,
      ...toSecurity,
    },
  ];
  if (isMsp) {
    list.push({
      key: 'mspDigestEmails',
      name: 'MSP Weekly Digest',
      when: digest ? `A summary of every tenant, ${scheduleText(digest.day, digest.hour)}` : 'A summary of every tenant, once a week',
      off: digest?.enabled !== true,
      featureTo: '/tenants/fleet-report',
      featurePage: 'Fleet Report',
    });
  }
  return list;
}

function UserSwitch({ data, item }: { data: EmailNotificationsConfig; item: (typeof SWITCHES)[number] }) {
  const save = useSaveEmailNotifications();
  const [error, setError] = useState('');
  const onChange = async (value: boolean) => {
    setError('');
    try { await save.mutateAsync({ [item.key]: value }); }
    catch (e) { setError((e as Error).message || 'Failed to save'); }
  };
  return (
    <>
      {error && <span className="text-[0.78rem] text-red-500">{error}</span>}
      <ToggleSwitch
        size="small"
        checked={data[item.key]}
        disabled={save.isPending}
        onCheckedChange={(v) => void onChange(v)}
        aria-label={item.name}
        data-testid={`email-switch-${item.key}`}
      />
    </>
  );
}

export function EmailNotifications() {
  const notifications = useEmailNotifications();
  const security = useSecurityConfig();
  const isMsp = useMspStatus().data?.available === true;
  const digest = useMspDigest(isMsp);
  const [editing, setEditing] = useState<AdminEmail | null>(null);
  const data = notifications.data;

  if (notifications.isLoading) return <SettingsLoading />;
  if (!data) {
    return (
      <LoadErrorCallout
        error={notifications.error}
        noun="the email notification settings"
        onRetry={() => void notifications.refetch()}
        retrying={notifications.isFetching}
        testId="email-notifications-load"
        className=""
      />
    );
  }

  return (
    <div className="max-w-3xl flex flex-col gap-4">
      <Intro className="mb-1">Every email the app sends, who gets it, and whether it is on.</Intro>
      {!data.smtpEnabled && (
        <Callout variant="warning">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span>Email sending is off, so none of these emails are sent.</span>
            <Link to="/settings?tab=smtp" className="font-medium underline">Set Up SMTP</Link>
          </div>
        </Callout>
      )}

      <NotificationGroup icon={<UserRound size={18} />} title="Emails To Users" description="Sent to the person the event is about.">
        {ALWAYS_SENT.map((item) => (
          <NotificationRow key={item.name} name={item.name} when={item.when} to={item.to} testId="email-always-on"
            action={<Badge variant="green" size="xs">Always On</Badge>} />
        ))}
        {SWITCHES.map((item) => (
          <NotificationRow key={item.key} name={item.name} when={item.when} to={item.to} testId={`email-row-${item.key}`}
            action={<UserSwitch data={data} item={item} />} />
        ))}
      </NotificationGroup>

      <NotificationGroup icon={<ShieldCheck size={18} />} title="Emails To Admins"
        description="Sent to the addresses you list. Whether and when an alert runs stays with its feature.">
        {adminEmails(isMsp, data.netbirdCloud, security.data, digest.data).map((item) => {
          const recipients = data[item.key];
          return (
            <NotificationRow
              key={item.key}
              testId={`email-row-${item.key}`}
              name={item.name}
              when={(
                <>
                  {item.when} · <Link to={item.featureTo} className={linkClass}>{item.featurePage}</Link>
                </>
              )}
              to={recipients.length ? <><b className="font-medium text-nb-gray-100">{recipientsText(recipients)}</b> · {recipients.join(', ')}</> : recipientsText(recipients)}
              action={(
                <>
                  {item.off && <Badge variant="gray" size="xs">Off</Badge>}
                  <Button variant="secondary" size="xs" onClick={() => setEditing(item)} data-testid={`email-edit-${item.key}`}>
                    {recipients.length ? 'Edit Recipients' : 'Add Recipients'}
                  </Button>
                </>
              )}
            />
          );
        })}
      </NotificationGroup>

      {editing && <RecipientsModal email={editing} initial={data[editing.key]} onClose={() => setEditing(null)} />}
    </div>
  );
}
