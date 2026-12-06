import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import Button from '@nb/components/Button';
import { Input } from '@nb/components/Input';
import { FormField, UserPicker, useUserChoices } from '@/components/access/AccessFormParts';
import { SmallBadge } from '@/components/access/AccessCells';
import { useApproverConfig, useAdGroups, useUsers } from '@/lib/queries';
import { useSaveApproverConfig } from '@/lib/mutations';
import { approvalsPayload, delegationActive, type ApproverRow, type DelegateRow } from '@/lib/settingsView';
import { Feedback, IdSelector, Intro, PanelTitle, SettingsLoading, SettingsPanel } from './SettingsParts';

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="default-outline" size="xs" className="!px-2.5 shrink-0" onClick={onClick} title="Remove" aria-label="Remove">
      <X size={14} />
    </Button>
  );
}

export function Approvals() {
  const { data, isLoading } = useApproverConfig();
  const save = useSaveApproverConfig();
  const userOpts = useUserChoices(useUsers().data);
  const adGroups = useAdGroups().data || [];
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [tgChat, setTgChat] = useState('');
  const [approvers, setApprovers] = useState<ApproverRow[]>([]);
  const [delegates, setDelegates] = useState<DelegateRow[]>([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (data) {
      setGroupIds(data.groupIds || []);
      setTgChat(data.telegramChatId || '');
      setApprovers((data.telegramApprovers || []).map((a) => ({ telegramId: a.telegramId, userId: a.userId })));
      setDelegates((data.delegates || []).map((d) => ({ userId: d.user.id, from: d.from, until: d.until, user: d.user })));
    }
  }, [data]);

  const setRow = (i: number, patch: Partial<ApproverRow>) =>
    setApprovers((p) => p.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRow = () => setApprovers((p) => [...p, { telegramId: '', userId: '' }]);
  const removeRow = (i: number) => setApprovers((p) => p.filter((_, idx) => idx !== i));

  const setDeleg = (i: number, patch: Partial<Pick<DelegateRow, 'userId' | 'from' | 'until'>>) =>
    setDelegates((p) => p.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addDeleg = () => setDelegates((p) => [...p, { userId: '', from: '', until: '' }]);
  const removeDeleg = (i: number) => setDelegates((p) => p.filter((_, idx) => idx !== i));
  const todayKey = new Date().toISOString().slice(0, 10);

  const onSave = async () => {
    setError('');
    const result = approvalsPayload({ groupIds, chatId: tgChat, approvers, delegates }, userOpts);
    if ('error' in result) { setError(result.error); return; }
    try {
      await save.mutateAsync(result.payload);
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError((e as Error).message || 'Failed to save'); }
  };

  if (isLoading) return <SettingsLoading />;
  return (
    <div className="max-w-2xl">
      <Intro>
        Decide who can approve or deny <b>access requests</b> - without granting them full admin. Approvers see the
        <b> Access Requests</b> page and can act on the Telegram buttons.
      </Intro>

      <div className="flex flex-col gap-4">
        <SettingsPanel>
          <PanelTitle title="In-App Approvers (Entra Group)"
            description="Members of these Entra (Azure AD) groups can approve/deny requests in the app - no admin rights needed." />
          <FormField label="Approver Groups" help="Members of these groups can approve/deny requests. Requires the app's Microsoft Graph group-read permission (see docs/permissions).">
            <IdSelector options={adGroups} ids={groupIds} onChange={setGroupIds} placeholder="Select groups..." searchPlaceholder="Search groups..." />
          </FormField>
        </SettingsPanel>

        <SettingsPanel className="flex flex-col gap-4">
          <PanelTitle className="mb-0" title="Telegram Approvals"
            description="Post Approve/Deny buttons to Telegram. Only the mapped Telegram users below may act on them, and each approval is attributed to the system user you map it to. The bot receives presses via a webhook (registered when Telegram is enabled with a public BASE_URL)." />
          <FormField label="Approvals Group Chat ID (Optional)" help="Post buttons to a SEPARATE group (keep them out of the logs group). Empty = the main group's “Access requests” topic. Add the bot to this group too.">
            <Input value={tgChat} onChange={(e) => setTgChat(e.target.value)} placeholder="e.g. -1002233445566" />
          </FormField>
          <FormField label="Approver Telegram Users" help="Map each approver's Telegram user ID (get it from @userinfobot) to their user in the system. Approvals are logged under the system user. No rows = nobody can approve from Telegram.">
            <div className="flex flex-col gap-2">
              {approvers.length > 0 && (
                <div className="hidden sm:flex items-center gap-2 px-0.5 text-[0.7rem] uppercase tracking-wide text-nb-gray-400">
                  <span className="flex-1">System User</span>
                  <span className="w-48">Telegram User ID</span>
                  <span className="w-9" />
                </div>
              )}
              {approvers.map((a, i) => (
                <div key={i} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <div className="flex-1 min-w-[180px]">
                    <UserPicker users={userOpts} value={a.userId} onChange={(v) => setRow(i, { userId: v })} />
                  </div>
                  <div className="w-40 sm:w-48">
                    <Input value={a.telegramId} onChange={(e) => setRow(i, { telegramId: e.target.value })} placeholder="123456789" className="font-mono text-[0.82rem]" aria-label="Telegram User ID" />
                  </div>
                  <RemoveButton onClick={() => removeRow(i)} />
                </div>
              ))}
              <div><Button variant="secondary" size="xs" onClick={addRow}><Plus size={14} /> Add Approver</Button></div>
            </div>
          </FormField>
          <div className="text-[0.78rem] text-nb-gray-400">
            Webhook: {data?.webhookConfigured ? <span className="text-green-500">registered</span> : <span className="text-nb-gray-500">not registered - enable Telegram (Telegram tab) and Save; requires a public BASE_URL.</span>}
          </div>
        </SettingsPanel>

        <SettingsPanel>
          <PanelTitle title="Approval Delegation"
            description={<>Cover an approver's absence: give a user <b>time-boxed</b> approval rights (in-app - the Access Requests page and its actions). Active from the start date through the end date (inclusive), then expires by itself. Delegations appear in the weekly review digest while active.</>} />
          <div className="flex flex-col gap-2">
            {delegates.length > 0 && (
              <div className="hidden sm:flex items-center gap-2 px-0.5 text-[0.7rem] uppercase tracking-wide text-nb-gray-400">
                <span className="flex-1">Delegate</span>
                <span className="w-40">From</span>
                <span className="w-40">Until</span>
                <span className="w-24" />
              </div>
            )}
            {delegates.map((d, i) => (
              <div key={i} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <div className="flex-1 min-w-[180px]">
                  <UserPicker users={userOpts} value={d.userId} onChange={(v) => setDeleg(i, { userId: v })} />
                </div>
                <div className="w-40">
                  <Input type="date" value={d.from} onChange={(e) => setDeleg(i, { from: e.target.value })} aria-label="From" />
                </div>
                <div className="w-40">
                  <Input type="date" value={d.until} onChange={(e) => setDeleg(i, { until: e.target.value })} aria-label="Until" />
                </div>
                <span className="w-24 inline-flex items-center justify-end gap-1.5">
                  {delegationActive(d, todayKey) && <SmallBadge variant="green">Active</SmallBadge>}
                  <RemoveButton onClick={() => removeDeleg(i)} />
                </span>
              </div>
            ))}
            <div><Button variant="secondary" size="xs" onClick={addDeleg}><Plus size={14} /> Add Delegation</Button></div>
          </div>
        </SettingsPanel>

        <div className="flex items-center gap-3">
          <Button variant="primary" onClick={onSave} disabled={save.isPending || !data}>{save.isPending ? 'Saving...' : 'Save'}</Button>
          <Feedback saved={saved} error={error} />
        </div>

        <p className="text-[0.82rem] text-nb-gray-400">
          Rules for <b>auto-approving</b> requests (trusted groups, self-service resources) live on the <b>Access Requests</b> page, under the <b>Auto-Approval</b> tab.
        </p>
      </div>
    </div>
  );
}
