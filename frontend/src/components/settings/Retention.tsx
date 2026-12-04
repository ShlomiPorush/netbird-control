import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { FormField } from '@/components/access/AccessFormParts';
import { getTenantMode } from '@/lib/api';
import { useRetention, useSystemHealth } from '@/lib/queries';
import { useSaveRetention } from '@/lib/mutations';
import { formatMaybeDate } from '@/lib/logfmt';
import { RETENTION_WARN_DAYS, retentionHint, retentionWarn } from '@/lib/settingsView';
import { fmtCount } from '@/lib/systemHealth';
import { CheckRow, Feedback, Intro, SettingsLoading, SettingsPanel } from './SettingsParts';

export function Retention() {
  const inTenantMode = !!getTenantMode();
  const { data, isLoading } = useRetention();
  const health = useSystemHealth(!inTenantMode).data;
  const save = useSaveRetention();
  const [days, setDays] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (data) setDays(data.days || 0); }, [data]);

  const onSave = async () => {
    if (days === null) return;
    setError('');
    try {
      await save.mutateAsync(days);
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError((e as Error).message || 'Failed to save'); }
  };

  if (isLoading || days === null) return <SettingsLoading />;
  const enabled = days > 0;

  return (
    <div className="max-w-2xl">
      <Intro>
        How long <b>traffic events</b> and <b>NetBird events</b> are kept. When enabled, a daily job
        purges everything older than the window. Disabled = data is kept <b>forever</b>.
        The app's own audit trail and IP history are <b>never</b> purged.
      </Intro>

      <div className="flex flex-col gap-4">
        {health && (
          <SettingsPanel className="text-sm">
            <h2 className="text-sm font-semibold text-nb-gray-100 mb-1.5">Currently Stored</h2>
            <p className="text-nb-gray-400">
              Traffic events: <b className="text-nb-gray-200">~{fmtCount(health.db.events.rows)}</b>
              {health.db.events.oldest && <> (oldest {formatMaybeDate(health.db.events.oldest)})</>}
              {' '}· NetBird events: <b className="text-nb-gray-200">~{fmtCount(health.db.adminEvents.rows)}</b>
              {health.db.adminEvents.oldest && <> (oldest {formatMaybeDate(health.db.adminEvents.oldest)})</>}
            </p>
            {health.retention.last && !health.retention.last.error && (
              <p className="mt-1 text-nb-gray-400">
                Last purge {formatMaybeDate(health.retention.last.at)} - {(health.retention.last.events || 0) + (health.retention.last.adminEvents || 0)} rows removed.
              </p>
            )}
            {health.retention.last?.error && (
              <p className="mt-1 text-red-500">Last purge failed: {health.retention.last.error}</p>
            )}
          </SettingsPanel>
        )}

        <SettingsPanel className="flex flex-col gap-4">
          <CheckRow checked={enabled} onChange={(v) => setDays(v ? (days || RETENTION_WARN_DAYS) : 0)} title="Enable Retention Purge" />
          {enabled && (
            <>
              <FormField label="Keep Events For">
                <div className="flex items-center gap-2">
                  <div className="w-32">
                    <Input type="number" min={1} max={3650} value={days}
                      onChange={(e) => setDays(parseInt(e.target.value, 10) || 0)} />
                  </div>
                  <span className="text-sm text-nb-gray-400">days</span>
                </div>
                <HelpText className="mt-1.5 mb-0">
                  {retentionHint(days)}
                  Events older than this are deleted daily, in batches. Maximum 3650 (10 years).
                </HelpText>
              </FormField>
              {retentionWarn(days) && (
                <Callout variant="warning" icon={<AlertTriangle size={14} className="shrink-0 relative top-[3px]" />}>
                  Below 24 months ({RETENTION_WARN_DAYS} days). If your compliance policy requires keeping logs for
                  at least 24 months, raise this - purged events cannot be recovered.
                </Callout>
              )}
            </>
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
