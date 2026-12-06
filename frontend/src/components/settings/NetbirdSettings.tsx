import { useEffect, useState } from 'react';
import Button from '@nb/components/Button';
import { useNetbirdSettings } from '@/lib/queries';
import { useSaveNetbirdSettings } from '@/lib/mutations';
import { getTenantMode } from '@/lib/api';
import type { NetbirdNbSettings } from '@/lib/types';
import { NetbirdCategoryCards } from './NetbirdFields';
import { Feedback, Intro, SettingsLoading } from './SettingsParts';

export function NetbirdSettings() {
  const { data, isLoading } = useNetbirdSettings();
  const save = useSaveNetbirdSettings();
  const [form, setForm] = useState<NetbirdNbSettings | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const inTenantMode = !!getTenantMode();

  useEffect(() => {
    if (data && !form) setForm(data.nb);
  }, [data, form]);

  if (isLoading || !data || !form) return <SettingsLoading />;

  const setNb = (patch: Partial<NetbirdNbSettings>) => setForm({ ...form, ...patch });

  const onSave = async () => {
    setError('');
    try {
      const res = await save.mutateAsync(form);
      setForm(res.nb);
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError((e as Error).message || 'Failed to save'); }
  };

  return (
    <div className="max-w-2xl">
      <Intro className="mb-4">
        {inTenantMode
          ? "Edit the managed tenant's own live NetBird account settings. Changes apply immediately to that tenant's account."
          : "Edit this account's live NetBird settings. Changes apply immediately to the whole account."}
        {' '}This is the account's actual configuration - separate from Tenant Defaults, which only seeds new tenants.
      </Intro>

      <div className="flex flex-col gap-4">
        <NetbirdCategoryCards nb={form} setNb={setNb} mfaSupported={data.mfaSupported} variant="live" />

        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="primary" onClick={onSave} disabled={save.isPending}>{save.isPending ? 'Saving...' : 'Save Settings'}</Button>
          <Feedback saved={saved} error={error} />
        </div>
      </div>
    </div>
  );
}
