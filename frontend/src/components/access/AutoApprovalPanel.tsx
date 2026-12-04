import { useMemo, useState, type ReactNode } from 'react';
import type { ColumnDef, SortingState, Table } from '@tanstack/react-table';
import { Ban, FolderGit2, Hourglass, Network as NetworkIcon, PlusCircle, ShieldCheck, Trash2, Zap } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import Paragraph from '@nb/components/Paragraph';
import SquareIcon from '@nb/components/SquareIcon';
import { ToggleSwitch } from '@nb/components/ToggleSwitch';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { useLocalStorage } from '@nb/hooks/useLocalStorage';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { RuleModal, TrustedModal } from '@/components/access/AutoApprovalModals';
import { TARGET_META } from '@/components/access/targets';
import { LoadErrorCallout } from '@/components/ui/LoadErrorCallout';
import { useConfirm } from '@/contexts/ConfirmContext';
import {
  accessSummary, capLabel, removeAt, setEnabledAt, targetNames, upsertAt, type ConfigEdit,
} from '@/lib/accessManagement';
import { useSaveAutoApproval } from '@/lib/mutations';
import { useAdGroups, useAutoApprovalConfig } from '@/lib/queries';
import type { AutoApprovalAccess, AutoApprovalConfig, AutoApprovalRule, AutoApprovalTrusted } from '@/lib/types';

type TrustedRow = { id: string; index: number; entry: AutoApprovalTrusted };
type RuleRow = { id: string; index: number; entry: AutoApprovalRule };
type GroupNameOf = (id: string) => string;

const PAUSED_TITLE = 'Paused - click to enable';
const ACTIVE_TITLE = 'Active - click to pause';

function GroupBadges({ ids, groupName }: { ids: string[]; groupName: GroupNameOf }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ids.map((gid) => (
        <SmallBadge key={gid} variant="gray"><FolderGit2 size={11} />{groupName(gid)}</SmallBadge>
      ))}
    </div>
  );
}

function CapBadge({ minutes }: { minutes: number }) {
  return <SmallBadge variant={minutes ? 'blue' : 'gray'}><Hourglass size={11} />{capLabel(minutes)}</SmallBadge>;
}

function AccessBadges({ access }: { access?: AutoApprovalAccess | null }) {
  if (!access) return <SmallBadge variant="gray">As Exposed</SmallBadge>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {access.tcp && <SmallBadge variant="yellow">TCP: {access.tcp.length ? access.tcp.join(', ') : 'all'}</SmallBadge>}
      {access.udp && <SmallBadge variant="yellow">UDP: {access.udp.length ? access.udp.join(', ') : 'all'}</SmallBadge>}
      {access.icmp && <SmallBadge variant="yellow">Ping</SmallBadge>}
    </div>
  );
}

function hasNetworkScope(t: AutoApprovalTrusted): boolean {
  return !!t.networkMode && t.networkMode !== 'all' && !!t.networks?.length;
}

function NetworkScope({ entry }: { entry: AutoApprovalTrusted }) {
  if (!hasNetworkScope(entry)) return null;
  const allow = entry.networkMode === 'allow';
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[0.72rem] text-nb-gray-400">{allow ? 'Only:' : 'Except:'}</span>
      {(entry.networks || []).map((n) => (
        <SmallBadge key={n.id} variant={allow ? 'green' : 'red'}><NetworkIcon size={11} />{n.name || n.id}</SmallBadge>
      ))}
    </div>
  );
}

function BlockedCell({ entry }: { entry: AutoApprovalTrusted }) {
  const blocked = entry.excludedTargets || [];
  if (!blocked.length && !hasNetworkScope(entry)) return <span className="text-nb-gray-400 text-xs italic">None</span>;
  return (
    <div className="flex flex-col gap-1.5">
      {blocked.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {blocked.map((x) => <SmallBadge key={`${x.type}-${x.id}`} variant="red"><Ban size={11} />{x.name || x.id}</SmallBadge>)}
        </div>
      )}
      <NetworkScope entry={entry} />
    </div>
  );
}

function RuleTargets({ entry }: { entry: AutoApprovalRule }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {entry.targets.map((t) => (
        <SmallBadge key={`${t.type}-${t.id}`} variant="gray">
          <span className="inline-flex">{TARGET_META[t.type].icon}</span>{t.name || t.id}
        </SmallBadge>
      ))}
    </div>
  );
}

function RowActions({ enabled, busy, onToggle, onDelete, label }: {
  enabled: boolean;
  busy: boolean;
  onToggle: (on: boolean) => void;
  onDelete: () => void;
  label: string;
}) {
  return (
    <div className="flex items-center justify-end gap-2.5 pr-4" onClick={(e) => e.stopPropagation()}>
      <ToggleSwitch
        size="small"
        checked={enabled}
        disabled={busy}
        title={enabled ? ACTIVE_TITLE : PAUSED_TITLE}
        aria-label={enabled ? `Pause ${label}` : `Enable ${label}`}
        onCheckedChange={onToggle}
      />
      <Button variant="secondary" className="!px-3" aria-label={`Delete ${label}`} title="Delete" disabled={busy} onClick={onDelete}>
        <Trash2 size={15} />
      </Button>
    </div>
  );
}

function SectionHeading({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action: ReactNode }) {
  return (
    <div className="p-default flex flex-col sm:flex-row sm:items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-lg">{icon}{title}</h2>
        <Paragraph className="text-sm">{children}</Paragraph>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

function EmptyCard({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return (
    <GetStartedTest
      icon={<SquareIcon icon={icon} color="gray" size="large" />}
      title={title}
      description={description}
    />
  );
}

export function AutoApprovalPanel() {
  const config = useAutoApprovalConfig();
  const { data: adGroups } = useAdGroups();
  const save = useSaveAutoApproval();
  const confirm = useConfirm();
  const [trustedEdit, setTrustedEdit] = useState<ConfigEdit | null>(null);
  const [ruleEdit, setRuleEdit] = useState<ConfigEdit | null>(null);
  const [error, setError] = useState('');
  const [trustedSorting, setTrustedSorting] = useLocalStorage<SortingState>('netbird-table-sort/auto-approval-trusted', []);
  const [rulesSorting, setRulesSorting] = useLocalStorage<SortingState>('netbird-table-sort/auto-approval-rules', []);

  const trusted = useMemo(() => config.data?.trusted || [], [config.data]);
  const rules = useMemo(() => config.data?.rules || [], [config.data]);
  const groupName = useMemo<GroupNameOf>(() => {
    const names = new Map((adGroups || []).map((g) => [g.id, g.name]));
    return (id) => names.get(id) || `${id.slice(0, 8)}…`;
  }, [adGroups]);

  const persist = async (next: Partial<AutoApprovalConfig>) => {
    setError('');
    await save.mutateAsync({ trusted, rules, ...next });
  };
  const persistQuietly = (next: Partial<AutoApprovalConfig>) => {
    persist(next).catch((e) => setError((e as Error).message || 'Failed to save'));
  };

  const deleteTrusted = async (row: TrustedRow) => {
    const ok = await confirm({
      title: 'Delete Trusted Groups?',
      message: `Members of ${row.entry.groupIds.map(groupName).join(', ') || 'these groups'} will no longer be approved automatically. Their requests go to normal review.`,
      confirmText: 'Delete',
    });
    if (ok) persistQuietly({ trusted: removeAt(trusted, row.index) });
  };
  const deleteRule = async (row: RuleRow) => {
    const ok = await confirm({
      title: 'Delete Self-Service Rule?',
      message: `Requests for ${targetNames(row.entry.targets) || 'these targets'} will no longer be approved automatically. They go to normal review.`,
      confirmText: 'Delete',
    });
    if (ok) persistQuietly({ rules: removeAt(rules, row.index) });
  };

  const trustedRows = useMemo<TrustedRow[]>(() => trusted.map((entry, index) => ({ id: `trusted-${index}`, index, entry })), [trusted]);
  const ruleRows = useMemo<RuleRow[]>(() => rules.map((entry, index) => ({ id: `rule-${index}`, index, entry })), [rules]);

  const trustedColumns = useMemo<ColumnDef<TrustedRow>[]>(() => [
    {
      id: 'groups',
      accessorFn: (x) => x.entry.groupIds.map(groupName).join(', ').toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Groups</DataTableHeader>,
      cell: ({ row }) => <GroupBadges ids={row.original.entry.groupIds} groupName={groupName} />,
    },
    {
      id: 'blocked',
      accessorFn: (x) => targetNames(x.entry.excludedTargets).toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Blocked Targets</DataTableHeader>,
      cell: ({ row }) => <BlockedCell entry={row.original.entry} />,
    },
    {
      id: 'maxDuration',
      accessorFn: (x) => x.entry.maxMinutes,
      sortingFn: 'basic',
      header: ({ column }) => <DataTableHeader column={column}>Max Duration</DataTableHeader>,
      cell: ({ row }) => <CapBadge minutes={row.original.entry.maxMinutes} />,
    },
    {
      id: 'actions',
      accessorKey: 'id',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => (
        <RowActions
          enabled={row.original.entry.enabled !== false}
          busy={save.isPending}
          label="these trusted groups"
          onToggle={(on) => persistQuietly({ trusted: setEnabledAt(trusted, row.original.index, on) })}
          onDelete={() => void deleteTrusted(row.original)}
        />
      ),
    },
  ], [groupName, save.isPending, trusted, rules]);

  const ruleColumns = useMemo<ColumnDef<RuleRow>[]>(() => [
    {
      id: 'targets',
      accessorFn: (x) => targetNames(x.entry.targets).toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Targets</DataTableHeader>,
      cell: ({ row }) => <RuleTargets entry={row.original.entry} />,
    },
    {
      id: 'groups',
      accessorFn: (x) => x.entry.groupIds.map(groupName).join(', ').toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Allowed Groups</DataTableHeader>,
      cell: ({ row }) => <GroupBadges ids={row.original.entry.groupIds} groupName={groupName} />,
    },
    {
      id: 'access',
      accessorFn: (x) => (accessSummary(x.entry.access) || 'As exposed').toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Granted Access</DataTableHeader>,
      cell: ({ row }) => <AccessBadges access={row.original.entry.access} />,
    },
    {
      id: 'maxDuration',
      accessorFn: (x) => x.entry.maxMinutes,
      sortingFn: 'basic',
      header: ({ column }) => <DataTableHeader column={column}>Max Duration</DataTableHeader>,
      cell: ({ row }) => <CapBadge minutes={row.original.entry.maxMinutes} />,
    },
    {
      id: 'actions',
      accessorKey: 'id',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => (
        <RowActions
          enabled={row.original.entry.enabled !== false}
          busy={save.isPending}
          label="this self-service rule"
          onToggle={(on) => persistQuietly({ rules: setEnabledAt(rules, row.original.index, on) })}
          onDelete={() => void deleteRule(row.original)}
        />
      ),
    },
  ], [groupName, save.isPending, trusted, rules]);

  if (config.error && !config.data) {
    return (
      <LoadErrorCallout
        error={config.error}
        noun="the auto-approval settings"
        onRetry={() => void config.refetch()}
        retrying={config.isFetching}
        testId="auto-approval"
      />
    );
  }

  const paused = (enabled?: boolean) => (enabled === false ? 'opacity-50' : '');

  return (
    <div className="flex flex-col gap-10 pt-2" data-testid="auto-approval">
      {error && (
        <div className="p-default">
          <Callout variant="error" data-testid="auto-approval-error">{error}</Callout>
        </div>
      )}

      <section>
        <SectionHeading
          icon={<ShieldCheck size={17} className="text-netbird" />}
          title="Trusted Requesters"
          action={(
            <Button variant="primary" disabled={!config.data} onClick={() => setTrustedEdit('new')} data-testid="add-trusted">
              <PlusCircle size={16} /> Add Groups
            </Button>
          )}
        >
          Members of these groups are approved automatically for <b>any</b> request - except the entry&apos;s <b>blocked targets</b> (critical resources that always go to review) - up to the entry&apos;s max duration.
        </SectionHeading>
        <DataTable
          uniqueKey="auto-approval-trusted"
          text="Trusted Requesters"
          data={trustedRows}
          columns={trustedColumns}
          isLoading={config.isPending}
          inset={false}
          sorting={trustedSorting}
          setSorting={setTrustedSorting}
          initialPageSize={25}
          showSearchAndFilters={false}
          keepFiltersInLocalStorage={false}
          paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-6 flex-wrap gap-4"
          cellClassName={(cell) => (cell.column.id === 'actions' ? '' : paused(cell.row.original.entry.enabled))}
          onRowClick={(row, cell) => { if (cell !== 'actions') setTrustedEdit(row.original.index); }}
          mobileRows={(table) => (
            <TrustedCards table={table} groupName={groupName} busy={save.isPending}
              onEdit={(row) => setTrustedEdit(row.index)}
              onToggle={(row, on) => persistQuietly({ trusted: setEnabledAt(trusted, row.index, on) })}
              onDelete={(row) => void deleteTrusted(row)} />
          )}
          getStartedCard={(
            <EmptyCard
              icon={<ShieldCheck size={20} className="text-nb-gray-200" />}
              title="No Trusted Groups"
              description="Add groups whose members (e.g. senior staff) should never wait for approval."
            />
          )}
        />
      </section>

      <section>
        <SectionHeading
          icon={<Zap size={17} className="text-netbird" />}
          title="Self-Service Resources"
          action={(
            <Button variant="primary" disabled={!config.data} onClick={() => setRuleEdit('new')} data-testid="add-self-service">
              <PlusCircle size={16} /> Add Rule
            </Button>
          )}
        >
          Requests for these targets are approved automatically for members of the allowed groups, up to the rule&apos;s max duration.
        </SectionHeading>
        <DataTable
          uniqueKey="auto-approval-rules"
          text="Self-Service Resources"
          data={ruleRows}
          columns={ruleColumns}
          isLoading={config.isPending}
          inset={false}
          sorting={rulesSorting}
          setSorting={setRulesSorting}
          initialPageSize={25}
          showSearchAndFilters={false}
          keepFiltersInLocalStorage={false}
          paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-6 flex-wrap gap-4"
          cellClassName={(cell) => (cell.column.id === 'actions' ? '' : paused(cell.row.original.entry.enabled))}
          onRowClick={(row, cell) => { if (cell !== 'actions') setRuleEdit(row.original.index); }}
          mobileRows={(table) => (
            <RuleCards table={table} groupName={groupName} busy={save.isPending}
              onEdit={(row) => setRuleEdit(row.index)}
              onToggle={(row, on) => persistQuietly({ rules: setEnabledAt(rules, row.index, on) })}
              onDelete={(row) => void deleteRule(row)} />
          )}
          getStartedCard={(
            <EmptyCard
              icon={<Zap size={20} className="text-nb-gray-200" />}
              title="No Self-Service Rules"
              description="Add a rule to let chosen groups get resources, networks or access profiles on demand - no approval needed."
            />
          )}
        />
      </section>

      {trustedEdit !== null && (
        <TrustedModal
          adGroups={adGroups || []}
          busy={save.isPending}
          initial={typeof trustedEdit === 'number' ? trusted[trustedEdit] : undefined}
          onSubmit={async (entry) => {
            await persist({ trusted: upsertAt(trusted, trustedEdit, entry) });
            setTrustedEdit(null);
          }}
          onClose={() => setTrustedEdit(null)}
        />
      )}
      {ruleEdit !== null && (
        <RuleModal
          adGroups={adGroups || []}
          busy={save.isPending}
          initial={typeof ruleEdit === 'number' ? rules[ruleEdit] : undefined}
          onSubmit={async (rule) => {
            await persist({ rules: upsertAt(rules, ruleEdit, rule) });
            setRuleEdit(null);
          }}
          onClose={() => setRuleEdit(null)}
        />
      )}
    </div>
  );
}

const CARD = 'min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930 p-3 cursor-pointer transition-colors';

function CardLabel({ children }: { children: ReactNode }) {
  return <div className="text-[0.68rem] font-medium uppercase tracking-wide text-nb-gray-400 mb-1">{children}</div>;
}

type CardHandlers<R> = {
  groupName: GroupNameOf;
  busy: boolean;
  onEdit: (row: R) => void;
  onToggle: (row: R, on: boolean) => void;
  onDelete: (row: R) => void;
};

function TrustedCards({ table, groupName, busy, onEdit, onToggle, onDelete }: { table: Table<TrustedRow> } & CardHandlers<TrustedRow>) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: row }) => {
        const { entry } = row;
        return (
          <div key={row.id} role="button" tabIndex={0} className={CARD} onClick={() => onEdit(row)}
            onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onEdit(row); }}>
            <div className="flex items-start justify-between gap-2">
              <div className={cn('min-w-0', entry.enabled === false && 'opacity-50')}>
                <GroupBadges ids={entry.groupIds} groupName={groupName} />
              </div>
              <div className="shrink-0 flex items-center gap-2 -mr-4">
                <CapBadge minutes={entry.maxMinutes} />
                <RowActions enabled={entry.enabled !== false} busy={busy} label="these trusted groups"
                  onToggle={(on) => onToggle(row, on)} onDelete={() => onDelete(row)} />
              </div>
            </div>
            {(entry.excludedTargets?.length || hasNetworkScope(entry)) ? (
              <div className={cn('mt-2', entry.enabled === false && 'opacity-50')}>
                <CardLabel>Blocked</CardLabel>
                <BlockedCell entry={entry} />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function RuleCards({ table, groupName, busy, onEdit, onToggle, onDelete }: { table: Table<RuleRow> } & CardHandlers<RuleRow>) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: row }) => {
        const { entry } = row;
        const dim = entry.enabled === false && 'opacity-50';
        return (
          <div key={row.id} role="button" tabIndex={0} className={CARD} onClick={() => onEdit(row)}
            onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onEdit(row); }}>
            <div className="flex items-start justify-between gap-2">
              <div className={cn('min-w-0', dim)}><RuleTargets entry={entry} /></div>
              <div className="shrink-0 flex items-center gap-2 -mr-4">
                <CapBadge minutes={entry.maxMinutes} />
                <RowActions enabled={entry.enabled !== false} busy={busy} label="this self-service rule"
                  onToggle={(on) => onToggle(row, on)} onDelete={() => onDelete(row)} />
              </div>
            </div>
            <div className={cn('mt-2', dim)}>
              <CardLabel>Allowed Groups</CardLabel>
              <GroupBadges ids={entry.groupIds} groupName={groupName} />
            </div>
            <div className={cn('mt-2', dim)}>
              <CardLabel>Granted Access</CardLabel>
              <AccessBadges access={entry.access} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
