import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, ScanSearch, ShieldCheck, UserSearch } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import { Input } from '@nb/components/Input';
import { Tabs, TabsList, TabsTrigger } from '@nb/components/Tabs';
import { SelectDropdown, type SelectOption } from '@nb/components/select/SelectDropdown';
import { cn } from '@nb/utils/helpers';
import { FormField } from '@/components/access/AccessFormParts';
import { UserResult, WhoResult } from '@/components/access/AccessCheckResults';
import {
  committedFields, isValidPort, portTakesNumber, sameCheck, toParams, type CheckFields, type CheckMode,
} from '@/lib/accessCheck';
import { useAccessCheckOptions, useUserAccessCheck, useWhoHasAccess } from '@/lib/queries';

const PROTOCOL_OPTIONS: SelectOption[] = [
  { value: 'any', label: 'Any' },
  { value: 'tcp', label: 'TCP' },
  { value: 'udp', label: 'UDP' },
  { value: 'icmp', label: 'ICMP' },
];

function twoLineItem(top: string, bottom?: string) {
  return () => (
    <span className="flex flex-col min-w-0 text-left">
      <span className="text-sm text-nb-gray-200 truncate">{top}</span>
      {bottom && <span className="text-xs text-nb-gray-400 truncate">{bottom}</span>}
    </span>
  );
}

function useCheckParams() {
  const [params, setParams] = useSearchParams();
  const mode: CheckMode = params.get('mode') === 'who' ? 'who' : 'user';
  const fields: CheckFields = {
    user: params.get('user') || '',
    target: params.get('target') || '',
    protocol: params.get('protocol') || 'any',
    port: params.get('port') || '',
  };
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  return { mode, fields, set };
}

export function AccessCheckView() {
  const { mode, fields, set } = useCheckParams();
  const opts = useAccessCheckOptions();
  const [draft, setDraft] = useState<CheckFields>(fields);
  useEffect(() => {
    setDraft({ user: fields.user, target: fields.target, protocol: fields.protocol, port: fields.port });
  }, [fields.user, fields.target, fields.protocol, fields.port]);

  const userOptions = useMemo<SelectOption[]>(() => (opts.data?.users || []).map((u) => {
    const email = u.email && u.email !== u.name ? u.email : undefined;
    return { value: u.id, label: u.name, searchValue: `${u.name} ${u.email}`, renderItem: twoLineItem(u.name, email) };
  }), [opts.data]);

  const targetOptions = useMemo<SelectOption[]>(() => {
    const d = opts.data;
    if (!d) return [];
    return [
      ...d.networks.map((n) => ({
        value: `network:${n.id}`,
        label: n.name,
        group: 'Networks',
        searchValue: `${n.name} Every resource in this network`,
        renderItem: twoLineItem(n.name, 'Every resource in this network'),
      })),
      ...d.resources.map((r) => {
        const subtitle = [r.address, r.network?.name, r.enabled === false ? 'disabled' : ''].filter(Boolean).join(' · ');
        return {
          value: `resource:${r.id}`,
          label: r.name,
          group: 'Resources',
          searchValue: `${r.name} ${subtitle}`,
          renderItem: twoLineItem(r.name, subtitle),
        };
      }),
    ];
  }, [opts.data]);

  const portEnabled = portTakesNumber(draft.protocol);
  const portValid = isValidPort(draft.port);
  const ready = !!draft.target && (mode === 'who' || !!draft.user) && portValid;
  const committed = toParams(fields.target, fields.protocol, fields.port);
  const userQ = useUserAccessCheck(mode === 'user' ? fields.user : '', mode === 'user' ? committed : null);
  const whoQ = useWhoHasAccess(mode === 'who' ? committed : null);
  const active = mode === 'user' ? userQ : whoQ;

  const run = () => {
    const next = committedFields(draft);
    if (committed && sameCheck(next, fields, mode)) void active.refetch();
    else set({ ...next });
  };

  return (
    <>
      <Tabs value={mode} onValueChange={(v) => set({ mode: v === 'who' ? 'who' : '' })} className="pb-0 mb-0">
        <TabsList justify="start" className="px-4 sm:px-8">
          <TabsTrigger value="user" data-testid="access-check-tab-user">
            <UserSearch size={14} />
            User Access
          </TabsTrigger>
          <TabsTrigger value="who" data-testid="access-check-tab-who">
            <ScanSearch size={14} />
            Who Has Access
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="p-default py-6 flex flex-col gap-5 min-w-0">
        <div className="rounded-md border border-nb-gray-900 bg-nb-gray-940 p-5 flex flex-col gap-4 min-w-0" data-testid="access-check-form">
          <div className={cn('grid gap-4', mode === 'user' && 'md:grid-cols-2')}>
            {mode === 'user' && (
              <FormField label="User">
                <SelectDropdown
                  value={draft.user}
                  onChange={(v) => setDraft((d) => ({ ...d, user: v }))}
                  options={userOptions}
                  isLoading={opts.isLoading}
                  showSearch
                  placeholder="Choose a user"
                  searchPlaceholder="Search users..."
                  data-testid="access-check-user"
                />
              </FormField>
            )}
            <FormField label="Resource Or Network">
              <SelectDropdown
                value={draft.target}
                onChange={(v) => setDraft((d) => ({ ...d, target: v }))}
                options={targetOptions}
                isLoading={opts.isLoading}
                showSearch
                placeholder="Choose a resource or network"
                searchPlaceholder="Search resources..."
                data-testid="access-check-target"
              />
            </FormField>
          </div>
          <div className="flex flex-wrap gap-4 items-end">
            <div className="w-[calc(50%-0.5rem)] sm:w-36">
              <FormField label="Protocol">
                <SelectDropdown
                  value={draft.protocol}
                  onChange={(v) => setDraft((d) => ({ ...d, protocol: v }))}
                  options={PROTOCOL_OPTIONS}
                />
              </FormField>
            </div>
            <div className="w-[calc(50%-0.5rem)] sm:w-32">
              <FormField label="Port">
                <Input
                  inputMode="numeric"
                  aria-label="Port"
                  placeholder={portEnabled ? 'Any' : '-'}
                  disabled={!portEnabled}
                  value={portEnabled ? draft.port : ''}
                  onChange={(e) => setDraft((d) => ({ ...d, port: e.target.value.trim() }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && ready) run();
                  }}
                  className={cn(!portValid && '!border-red-500/60')}
                  aria-invalid={!portValid}
                  data-testid="access-check-port"
                />
              </FormField>
            </div>
            <Button variant="primary" className="w-full sm:w-auto" onClick={run} disabled={!ready || active.isFetching} data-testid="access-check-run">
              {active.isFetching ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />} Check
            </Button>
          </div>
          {!portValid && <p className="-mt-2 text-xs text-red-500">Enter a port from 1 to 65535, or leave it empty for any port.</p>}
          {opts.isError && <Callout variant="error">{(opts.error as Error).message}</Callout>}
        </div>

        {active.isError && <Callout variant="error" data-testid="access-check-error">{(active.error as Error).message}</Callout>}
        {active.isFetching && !active.data && (
          <div className="flex justify-center py-10"><Loader2 size={22} className="animate-spin text-nb-gray-400" /></div>
        )}
        {mode === 'user' && userQ.data && !userQ.isError && <UserResult r={userQ.data} />}
        {mode === 'who' && whoQ.data && !whoQ.isError && <WhoResult r={whoQ.data} onDetails={(uid) => set({ mode: '', user: uid })} />}
      </div>
    </>
  );
}
