import { useEffect, useState } from 'react';
import Button from '@nb/components/Button';
import { Input } from '@nb/components/Input';
import { FormField } from '@/components/access/AccessFormParts';
import { useNetbirdApiConfig, useMspStatus } from '@/lib/queries';
import { useSaveNetbirdApi, useSetProvisioningToken } from '@/lib/mutations';
import { typedSecret } from '@/lib/settingsView';
import { Feedback, Intro, SettingsLoading, SettingsPanel, StatusDot } from './SettingsParts';

const ENV_HINT = 'Managed by an environment variable - edit it in your deployment config, not here.';

export function NetbirdApi() {
  const { data, isLoading } = useNetbirdApiConfig();
  const save = useSaveNetbirdApi();
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (data) setUrl(data.url); }, [data]);

  const onSave = async () => {
    setError('');
    try {
      await save.mutateAsync({ url: url.trim(), token: typedSecret(token) });
      setToken('');
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError((e as Error).message || 'Failed to save');
    }
  };

  const urlLocked = !!data?.urlFromEnv;
  const tokenLocked = !!data?.tokenFromEnv;
  const bothLocked = urlLocked && tokenLocked;
  const canSave = !bothLocked
    && (urlLocked || !!url.trim())
    && (tokenLocked || !!data?.hasToken || !!token.trim());

  return (
    <div className="max-w-xl">
      <Intro>
        Connect to your NetBird Management API to resolve users, peers and groups and to manage network resources.
        The token is stored on the server and never shown again.
      </Intro>
      {isLoading ? <SettingsLoading /> : (
        <SettingsPanel className="flex flex-col gap-5 p-5 sm:p-6">
          <FormField
            label="Management API URL"
            help={urlLocked ? ENV_HINT : 'Your NetBird management URL, e.g. https://api.netbird.io or https://netbird.example.com'}
          >
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://api.netbird.io" disabled={urlLocked} />
          </FormField>
          <FormField
            label="API Token (PAT)"
            help={tokenLocked
              ? ENV_HINT
              : data?.hasToken
                ? 'A token is configured. Leave blank to keep it, or enter a new one to replace it.'
                : 'Create a Personal Access Token in NetBird (Settings → Service Users / Access Tokens) and paste it here.'}
          >
            <Input
              type="password"
              autoComplete="new-password"
              value={tokenLocked ? '' : token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={tokenLocked ? '•••••••••••• (from environment)' : data?.hasToken ? '•••••••••••• (configured)' : 'nbp_...'}
              disabled={tokenLocked}
            />
          </FormField>

          <div className="flex flex-wrap items-center gap-3">
            {!bothLocked && (
              <Button variant="primary" onClick={onSave} disabled={save.isPending || !canSave}>
                {save.isPending ? 'Saving...' : 'Save'}
              </Button>
            )}
            <Feedback saved={saved} error={error} />
            {!save.isPending && !saved && !error && (
              <StatusDot on={!!data?.hasToken && !!data?.url}>{data?.hasToken && data?.url ? 'Connected' : 'Not configured'}</StatusDot>
            )}
          </div>

          <MspProvisioningSection />
        </SettingsPanel>
      )}
    </div>
  );
}

function MspProvisioningSection() {
  const msp = useMspStatus().data;
  const save = useSetProvisioningToken();
  const [token, setToken] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  if (!msp?.available) return null;

  const onSave = async (clear = false) => {
    setError('');
    try {
      await save.mutateAsync(clear ? '' : token.trim());
      setToken('');
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError((e as Error).message || 'Failed to save'); }
  };

  return (
    <div className="mt-1 border-t border-nb-gray-900 pt-5 flex flex-col gap-5">
      <div>
        <h3 className="text-sm font-medium text-nb-gray-100">MSP Provisioning Token</h3>
        <p className="mt-1 text-sm text-nb-gray-400">
          A token of a REAL user (an MSP admin who is in the tenants' permission groups) - a service user of
          your account cannot access tenants. Inside a tenant it is used only to create a managed service user + token and to send
          user invitations; everything else uses the tenant's own token. Rotation of tenant tokens is automatic.
        </p>
      </div>
      <FormField label="User Token (PAT)"
        help={msp.hasProvisioningToken ? 'A token is configured. Leave blank to keep it, or enter a new one to replace it.' : 'Create it under your OWN user in NetBird (Profile → Access Tokens).'}>
        <Input type="password" autoComplete="new-password" value={token} onChange={(e) => setToken(e.target.value)}
          placeholder={msp.hasProvisioningToken ? '•••••••••••• (configured)' : 'nbp_...'} />
      </FormField>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => onSave(false)} disabled={save.isPending || !token.trim()}>
          {save.isPending ? 'Saving...' : 'Save'}
        </Button>
        {msp.hasProvisioningToken && (
          <Button variant="secondary" onClick={() => onSave(true)} disabled={save.isPending}>Clear</Button>
        )}
        <Feedback saved={saved} error={error} />
        {!save.isPending && !saved && !error && (
          <StatusDot on={!!msp.hasProvisioningToken}>{msp.hasProvisioningToken ? 'Configured' : 'Not configured'}</StatusDot>
        )}
      </div>
    </div>
  );
}
