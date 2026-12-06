import { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { FormField } from '@/components/access/AccessFormParts';
import { cn } from '@/lib/cn';
import { useTenantDefaults } from '@/lib/queries';
import { useSaveTenantDefaults } from '@/lib/mutations';
import type { TenantDefaultsProfile } from '@/lib/types';
import { CategoryHeader, NetbirdCategoryCards, CARD, ROWS } from './NetbirdFields';
import { Feedback, Intro, SettingsLoading, SettingsPanel, ToggleRow } from './SettingsParts';

export function TenantDefaults() {
  const { data, isLoading } = useTenantDefaults();
  const save = useSaveTenantDefaults();
  const [form, setForm] = useState<TenantDefaultsProfile | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (data && !form) setForm(data.configured && data.profile ? data.profile : data.mainCurrent);
  }, [data, form]);

  if (isLoading || !data || !form) return <SettingsLoading />;

  const nb = form.nb;
  const setNb = (patch: Partial<TenantDefaultsProfile['nb']>) => setForm({ ...form, nb: { ...form.nb, ...patch } });
  const off = !nb.enabled;

  const onSave = async () => {
    setError('');
    try {
      await save.mutateAsync(form);
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError((e as Error).message || 'Failed to save'); }
  };
  const loadFromMain = () => { setForm(data.mainCurrent); setSaved(false); setError(''); };

  return (
    <div className="max-w-2xl">
      <Intro className="mb-4">
        These defaults are applied to every <b>new</b> tenant on creation, and by <b>Apply Defaults</b> in
        Settings Sync on the Tenants page. They are independent of your own account's settings - editing them here never changes
        this main account.
      </Intro>

      {!data.configured && (
        <Callout className="mb-5">
          No defaults profile is saved yet - new tenants currently inherit this main account's live settings.
          The form below is prefilled from those. Save to lock in an explicit profile.
        </Callout>
      )}

      <div className="flex flex-col gap-4">
        <SettingsPanel className={CARD}>
          <ToggleRow title={<span className="font-semibold">Apply NetBird Settings To New Tenants</span>}
            help="Applied to each new tenant's NetBird account. Turn off to leave a new tenant's account settings untouched."
            checked={nb.enabled} onChange={(v) => setNb({ enabled: v })} />
        </SettingsPanel>

        <div className={cn('flex flex-col gap-4', off && 'opacity-50 pointer-events-none')}>
          <NetbirdCategoryCards nb={nb} setNb={setNb} off={off} mfaSupported={data.mfaSupported} variant="defaults" />
        </div>

        <SettingsPanel className={CARD}>
          <CategoryHeader icon={SlidersHorizontal} title="App Defaults"
            description="This app's own per-tenant settings for new tenants." />
          <div className="border-t border-nb-gray-900 pt-4 flex flex-col gap-4">
            <FormField label="Data Retention (Days)" help="How long a new tenant keeps events. Leave empty to use this main account's retention.">
              <div className="w-32">
                <Input type="number" min={1} max={3650}
                  value={form.retentionDays ?? ''}
                  onChange={(e) => setForm({ ...form, retentionDays: e.target.value.trim() === '' ? null : (parseInt(e.target.value, 10) || 0) })} />
              </div>
            </FormField>
            <div className={ROWS}>
              <ToggleRow title="Copy Event Filtering Rules From Main"
                checked={form.copyFilterRules} onChange={(v) => setForm({ ...form, copyFilterRules: v })} />
              <ToggleRow title="Copy Blocklist From Main" help="Network-scoped entries are never copied."
                checked={form.copyBlocklist} onChange={(v) => setForm({ ...form, copyBlocklist: v })} />
            </div>
          </div>
        </SettingsPanel>

        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="primary" onClick={onSave} disabled={save.isPending}>{save.isPending ? 'Saving...' : 'Save Defaults'}</Button>
          <Button variant="secondary" onClick={loadFromMain} disabled={save.isPending}>Load Current Main Values</Button>
          <Feedback saved={saved} error={error} />
          <HelpText className="mb-0">Load Current Main Values fills the form from this account's live settings - it does not save.</HelpText>
        </div>
      </div>
    </div>
  );
}
