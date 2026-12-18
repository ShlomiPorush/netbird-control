import { useEffect, useId, useState, type ReactNode } from 'react';
import { Plus, Send, Trash2 } from 'lucide-react';
import Button from '@nb/components/Button';
import { Input } from '@nb/components/Input';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { ToggleSwitch } from '@nb/components/ToggleSwitch';
import { FormField } from '@/components/access/AccessFormParts';
import { cn } from '@/lib/cn';
import { useEdrAutoBypass, useSecurityConfig } from '@/lib/queries';
import { useSaveEdrAutoBypass, useSaveSecurity, useSendReviewDigest } from '@/lib/mutations';
import { edrDays, emailList, freeOs, nonNegative, toggleDay, workEndOption, workEndValue } from '@/lib/settingsView';
import type { EdrAutoBypassConfig, EdrBypassOs, SecurityConfig } from '@/lib/types';
import { CheckRow, Feedback, Intro, SettingsLoading, SettingsPanel } from './SettingsParts';

const DAY_OPTIONS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  .map((label, i) => ({ value: String(i), label }));
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, '0')}:00` }));
const WORK_DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DURATION_OPTIONS = [{ value: 'unlimited', label: 'Unlimited' }, { value: 'days', label: 'For N Days' }];

function NumField({ label, hint, value, onChange, suffix }: {
  label: string; hint?: string; value: number; onChange: (n: number) => void; suffix?: string;
}) {
  return (
    <FormField label={label} help={hint}>
      <div className="flex items-center gap-2">
        <div className="w-28 shrink-0">
          <Input type="number" min={0} value={String(value)} onChange={(e) => onChange(nonNegative(e.target.value))} />
        </div>
        {suffix && <span className="text-sm text-nb-gray-400">{suffix}</span>}
      </div>
    </FormField>
  );
}

function CardHeader({ title, enabled, onEnabledChange }: { title: string; enabled?: boolean; onEnabledChange?: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold text-nb-gray-100">{title}</h2>
      {onEnabledChange && (
        <span className="inline-flex items-center gap-2">
          <ToggleSwitch id={id} size="small" checked={!!enabled} onCheckedChange={onEnabledChange} aria-label={`${title} Enabled`} />
          <label htmlFor={id} className="cursor-pointer select-none text-sm text-nb-gray-300">Enabled</label>
        </span>
      )}
    </div>
  );
}

function CardText({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-nb-gray-400 text-[0.82rem] mt-0.5', className)}>{children}</p>;
}

const EDR_OS_OPTIONS: { value: EdrBypassOs; label: string }[] = [
  { value: 'ios', label: 'iOS / iPadOS' },
  { value: 'android', label: 'Android' },
  { value: 'linux', label: 'Linux' },
  { value: 'windows', label: 'Windows' },
  { value: 'macos', label: 'macOS' },
];

function AutoEdrBypass() {
  const { data, isLoading } = useEdrAutoBypass();
  const save = useSaveEdrAutoBypass();
  const [cfg, setCfg] = useState<EdrAutoBypassConfig | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (data) setCfg({ enabled: data.enabled, rules: (data.rules || []).map((r) => ({ ...r })) }); }, [data]);

  if (isLoading || !cfg) return null;

  const free = freeOs(cfg.rules, EDR_OS_OPTIONS);
  const patchRule = (i: number, p: Partial<EdrAutoBypassConfig['rules'][number]>) =>
    setCfg((c) => (c ? { ...c, rules: c.rules.map((r, x) => (x === i ? { ...r, ...p } : r)) } : c));
  const removeRule = (i: number) => setCfg((c) => (c ? { ...c, rules: c.rules.filter((_, x) => x !== i) } : c));
  const addRule = () => {
    if (!free.length) return;
    setCfg((c) => (c ? { ...c, rules: [...c.rules, { os: free[0].value, durationDays: null }] } : c));
  };

  const onSave = async () => {
    setError('');
    try {
      await save.mutateAsync(cfg);
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError((e as Error).message || 'Failed to save'); }
  };

  return (
    <SettingsPanel>
      <CardHeader title="Automatic EDR Bypass" enabled={cfg.enabled} onEnabledChange={(v) => setCfg({ ...cfg, enabled: v })} />
      <CardText className="mb-3">
        Devices that can never run the EDR agent (phones, Linux servers) are compliance-blocked and need a manual
        bypass each. A rule bypasses every blocked device of that platform automatically, on each device sync -
        exactly like an admin clicking Bypass. Each application is audited and sent to the Security Alerts topic.
        <br />
        <b>The operating system is self-reported by the client and can be spoofed - use only for platforms your EDR cannot support.</b>
      </CardText>
      <div className={cn('flex flex-col gap-2', !cfg.enabled && 'opacity-50')}>
        {cfg.rules.length === 0 && (
          <p className="text-nb-gray-400 text-[0.82rem]">No rules - nothing is bypassed automatically.</p>
        )}
        {cfg.rules.map((r, i) => (
          <div key={r.os} className="flex flex-wrap items-end gap-3 rounded-md border border-nb-gray-900 p-3">
            <div className="w-full sm:w-48">
              <FormField label="Operating System">
                <SelectDropdown
                  value={r.os}
                  onChange={(v) => patchRule(i, { os: v as EdrBypassOs })}
                  showSearch
                  options={EDR_OS_OPTIONS.filter((o) => o.value === r.os || free.some((f) => f.value === o.value))}
                />
              </FormField>
            </div>
            <div className="w-full sm:w-44">
              <FormField label="Duration">
                <SelectDropdown
                  value={r.durationDays === null ? 'unlimited' : 'days'}
                  onChange={(v) => patchRule(i, { durationDays: v === 'unlimited' ? null : (r.durationDays || 30) })}
                  showSearch
                  options={DURATION_OPTIONS}
                />
              </FormField>
            </div>
            {r.durationDays !== null && (
              <div className="w-32">
                <FormField label="Days (1-365)">
                  <Input type="number" min={1} max={365} value={String(r.durationDays)}
                    onChange={(e) => patchRule(i, { durationDays: edrDays(e.target.value) })} />
                </FormField>
              </div>
            )}
            <Button variant="secondary" onClick={() => removeRule(i)} title="Remove this rule">
              <Trash2 size={14} /> Remove
            </Button>
          </div>
        ))}
        <div>
          <Button variant="secondary" onClick={addRule} disabled={!free.length}
            title={free.length ? 'Add a rule for another platform' : 'Every platform already has a rule'}>
            <Plus size={14} /> Add Rule
          </Button>
        </div>
      </div>
      <CardText className="mt-3">
        <b>Unlimited</b> bypasses enter every access recertification round, so they are re-attested periodically.
        A <b>timed</b> bypass expires on schedule and is re-applied on the next sync while its rule stays on.
        Revoking a device's automatic bypass by hand (Peers page or Access Review) excludes that device permanently -
        it is never bypassed automatically again. Per account: rules act only on the account you are managing.
      </CardText>
      <div className="mt-3 flex items-center gap-3">
        <Button variant="primary" onClick={onSave} disabled={save.isPending}>{save.isPending ? 'Saving...' : 'Save Rules'}</Button>
        <Feedback saved={saved} error={error} />
      </div>
    </SettingsPanel>
  );
}

export function Security() {
  const { data, isLoading } = useSecurityConfig();
  const save = useSaveSecurity();
  const [cfg, setCfg] = useState<SecurityConfig | null>(null);
  const [emails, setEmails] = useState('');
  const [cloudEmails, setCloudEmails] = useState('');
  const [overlapEmails, setOverlapEmails] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const sendDigest = useSendReviewDigest();
  const [sendMsg, setSendMsg] = useState('');
  const onSendNow = async () => {
    setSendMsg('');
    try {
      const r = await sendDigest.mutateAsync();
      setSendMsg(`Sent - Telegram: ${r.telegram ? 'yes' : 'no'} · ${r.emails} email${r.emails === 1 ? '' : 's'}`);
    } catch (e) { setSendMsg((e as Error).message || 'Failed to send'); }
  };

  useEffect(() => {
    if (data) {
      setCfg(data);
      setEmails((data.reviewEmails || []).join(', '));
      setCloudEmails((data.cloudStatusEmails || []).join(', '));
      setOverlapEmails((data.overlapEmails || []).join(', '));
    }
  }, [data]);

  const patch = (p: Partial<SecurityConfig>) => setCfg((c) => (c ? { ...c, ...p } : c));

  const onSave = async () => {
    if (!cfg) return;
    setError('');
    try {
      await save.mutateAsync({ ...cfg, reviewEmails: emailList(emails), cloudStatusEmails: emailList(cloudEmails), overlapEmails: emailList(overlapEmails) });
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError((e as Error).message || 'Failed to save'); }
  };

  if (isLoading || !cfg) return <SettingsLoading />;
  return (
    <div className="max-w-2xl">
      <Intro>
        Session limits, access-request escalation, the weekly access review and anomaly alerts.
        Set any numeric limit to 0 to disable it.
      </Intro>

      <div className="flex flex-col gap-4">
        <SettingsPanel>
          <CardHeader title="Session Limits" />
          <CardText className="mb-3">
            Shorter sessions reduce exposure. The absolute caps count from the actual sign-in - activity doesn't extend them.
          </CardText>
          <div className="grid sm:grid-cols-3 gap-4">
            <NumField label="Idle Timeout" suffix="hours" hint="Signed out after this much inactivity." value={cfg.sessionIdleHours} onChange={(n) => patch({ sessionIdleHours: n })} />
            <NumField label="User Session Cap" suffix="hours" hint="Absolute cap for regular users." value={cfg.sessionMaxHours} onChange={(n) => patch({ sessionMaxHours: n })} />
            <NumField label="Admin Session Cap" suffix="hours" hint="Stricter absolute cap for admins." value={cfg.adminSessionMaxHours} onChange={(n) => patch({ adminSessionMaxHours: n })} />
          </div>
        </SettingsPanel>

        <SettingsPanel>
          <CardHeader title="Access-Request Escalation" />
          <CardText className="mb-3">
            Keep requests from sitting forever: one Telegram reminder, then automatic expiry (the requester is emailed).
          </CardText>
          <div className="grid sm:grid-cols-2 gap-4">
            <NumField label="Reminder After" suffix="minutes" hint="One reminder per pending request." value={cfg.requestReminderMinutes} onChange={(n) => patch({ requestReminderMinutes: n })} />
            <NumField label="Expire After" suffix="hours" hint="Undecided requests expire." value={cfg.requestExpireHours} onChange={(n) => patch({ requestExpireHours: n })} />
          </div>
        </SettingsPanel>

        <SettingsPanel>
          <CardHeader title="Weekly Access Review" enabled={cfg.reviewEnabled} onEnabledChange={(v) => patch({ reviewEnabled: v })} />
          <CardText className="mb-3">
            A digest of everything currently open - active grants, bypasses, auto-approval rules, permissions and pending
            requests - to the approvals Telegram chat and the emails below.
          </CardText>
          <div className="grid sm:grid-cols-2 gap-4">
            <FormField label="Day"><SelectDropdown value={String(cfg.reviewDay)} onChange={(v) => patch({ reviewDay: Number(v) })} showSearch options={DAY_OPTIONS} /></FormField>
            <FormField label="Hour" help="App time zone."><SelectDropdown value={String(cfg.reviewHour)} onChange={(v) => patch({ reviewHour: Number(v) })} showSearch options={HOUR_OPTIONS} /></FormField>
          </div>
          <div className="mt-3">
            <FormField label="Email Recipients (Optional)" help="Comma-separated; requires SMTP to be configured.">
              <Input value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="security@example.com, ops@example.com" />
            </FormField>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={onSendNow} disabled={sendDigest.isPending}
              title="Sends the digest immediately with the SAVED settings (save first if you changed recipients). Suppresses today's scheduled send.">
              <Send size={14} /> {sendDigest.isPending ? 'Sending...' : 'Send Now'}
            </Button>
            {sendMsg && <span className="text-sm text-nb-gray-400">{sendMsg}</span>}
          </div>
        </SettingsPanel>

        <SettingsPanel>
          <CardHeader title="Anomaly Alerts" enabled={cfg.anomalyEnabled} onEnabledChange={(v) => patch({ anomalyEnabled: v })} />
          <CardText className="mb-3">
            Telegram 🚨 on: a device switching country, a new device from a country the user was never seen in,
            admin actions outside working days/hours, and per-device traffic spikes. Route these to their own
            topic via Settings → Telegram → Security Alerts.
          </CardText>
          <div className="mb-4">
            <FormField label="Work Days" help="Admin actions on other days alert regardless of the hour.">
              <div className="flex flex-wrap gap-1.5">
                {WORK_DAY_LABELS.map((label, d) => {
                  const on = (cfg.workDays || []).includes(d);
                  return (
                    <button key={d} type="button" aria-pressed={on}
                      onClick={() => patch({ workDays: toggleDay(cfg.workDays || [], d) })}
                      className={cn('h-9 px-3 rounded-md border text-sm transition-colors',
                        on ? 'border-netbird/50 bg-netbird/10 text-netbird font-medium'
                          : 'border-nb-gray-700 text-nb-gray-300 hover:bg-nb-gray-900')}>
                      {label}
                    </button>
                  );
                })}
              </div>
            </FormField>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <FormField label="Work Hours Start" help="App time zone."><SelectDropdown value={String(cfg.workStart)} onChange={(v) => patch({ workStart: Number(v) })} showSearch options={HOUR_OPTIONS} /></FormField>
            <FormField label="Work Hours End"><SelectDropdown value={workEndOption(cfg.workEnd)} onChange={(v) => patch({ workEnd: workEndValue(v) })} showSearch options={HOUR_OPTIONS} /></FormField>
            <NumField label="Traffic Spike Multiplier" suffix="× hourly average" hint="Alert when a device exceeds this times its own 7-day hourly average." value={cfg.trafficMult} onChange={(n) => patch({ trafficMult: n })} />
            <NumField label="Traffic Spike Floor" suffix="MB/hour" hint="…and moved at least this much in the hour." value={cfg.trafficFloorMb} onChange={(n) => patch({ trafficFloorMb: n })} />
          </div>
        </SettingsPanel>

        <SettingsPanel>
          <CardHeader title="Background Job Alerts" enabled={cfg.schedAlertsEnabled !== false} onEnabledChange={(v) => patch({ schedAlertsEnabled: v })} />
          <CardText>
            Telegram 🚨 when a scheduled background job fails 3 times in a row (sync, expiry, notifications…),
            and ✅ once it recovers - one alert per breakage, not per failing run. Uses the same Security
            Alerts topic; job details live in Operations → System Health.
          </CardText>
        </SettingsPanel>

        <SettingsPanel>
          <CardHeader title="NetBird Cloud Status" enabled={cfg.cloudStatusEnabled !== false} onEnabledChange={(v) => patch({ cloudStatusEnabled: v })} />
          <CardText>
            Reads status.netbird.io every few minutes. Open incidents show on the Overview and in System Health.
            Only for accounts on NetBird Cloud.
          </CardText>
          {cfg.cloudStatusEnabled !== false && (
            <div className="mt-3 flex flex-col gap-3">
              <CheckRow checked={cfg.cloudStatusAlerts !== false} onChange={(v) => patch({ cloudStatusAlerts: v })}
                title="Alert When an Incident Opens or Closes" />
              {cfg.cloudStatusAlerts !== false && (
                <FormField label="Email Recipients (Optional)" help="Alerts go to the Security Alerts Telegram topic, and to these addresses. Comma-separated; requires SMTP.">
                  <Input value={cloudEmails} onChange={(e) => setCloudEmails(e.target.value)} placeholder="ops@example.com" />
                </FormField>
              )}
            </div>
          )}
        </SettingsPanel>

        <SettingsPanel>
          <CardHeader title="Address Overlap Alerts" enabled={cfg.overlapAlerts !== false} onEnabledChange={(v) => patch({ overlapAlerts: v })} />
          <CardText>
            Every 15 minutes, finds addresses used in more than one network, including domains that resolve to the
            same address, and emails each new overlap once. Covers every account, MSP tenants included.
          </CardText>
          {cfg.overlapAlerts !== false && (
            <div className="mt-3">
              <FormField label="Email Recipients" help="Comma-separated; requires SMTP. With no recipients, nothing is sent.">
                <Input value={overlapEmails} onChange={(e) => setOverlapEmails(e.target.value)} placeholder="security@example.com" />
              </FormField>
            </div>
          )}
        </SettingsPanel>

        <AutoEdrBypass />

        <SettingsPanel className="flex flex-col gap-4">
          <div>
            <CardHeader title="Access Recertification" />
            <CardText>
              Periodically open a review round on the <b>Access Review</b> page: every standing item
              (unlimited bypasses, feature permissions, auto-approval rules, recurring access) must be
              explicitly kept or revoked. Rounds are due 14 days after opening, with a Telegram nudge when overdue.
            </CardText>
          </div>
          <CheckRow checked={cfg.recertEnabled !== false} onChange={(v) => patch({ recertEnabled: v })} title="Open Rounds Automatically" />
          {cfg.recertEnabled !== false && (
            <div className="grid sm:grid-cols-2 gap-4">
              <NumField label="Review Interval" suffix="days (30-365)" hint="A new round opens this long after the previous one started. 90 = quarterly."
                value={cfg.recertIntervalDays} onChange={(n) => patch({ recertIntervalDays: n })} />
            </div>
          )}
        </SettingsPanel>

        <div className="flex items-center gap-3">
          <Button variant="primary" onClick={onSave} disabled={save.isPending}>{save.isPending ? 'Saving...' : 'Save'}</Button>
          <Feedback saved={saved} error={error} />
        </div>
      </div>
    </div>
  );
}
