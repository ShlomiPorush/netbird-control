import { useMemo, useState } from 'react';
import type { ColumnDef, SortingState, Table } from '@tanstack/react-table';
import { Ban, PlusCircle, SlidersHorizontal, Trash2 } from 'lucide-react';
import Button from '@nb/components/Button';
import { Callout } from '@nb/components/Callout';
import FancyToggleSwitch from '@nb/components/FancyToggleSwitch';
import Paragraph from '@nb/components/Paragraph';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { useLocalStorage } from '@nb/hooks/useLocalStorage';
import { SmallBadge } from '@/components/access/AccessCells';
import { FormField, TargetChipList } from '@/components/access/AccessFormParts';
import { TARGET_META } from '@/components/access/targets';
import { TargetSearch } from '@/components/access/TargetSearch';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { EditorModal, useSubmit } from '@/components/forms/EditorModal';
import { useConfirm } from '@/contexts/ConfirmContext';
import { addUniqueTarget, alsoBlocks } from '@/lib/accessManagement';
import { useSaveRequestLimits } from '@/lib/mutations';
import { useRequestLimits } from '@/lib/queries';
import type { AutoApprovalRuleTarget, GrantTarget, RequestLimitsChange } from '@/lib/types';

const SWITCHES = [
  { key: 'networks', label: 'Whole Networks', help: 'Every resource in a network, in one request.' },
  { key: 'ranges', label: 'Address Ranges', help: 'A resource that covers many addresses, such as 10.0.0.0/24.' },
  { key: 'profiles', label: 'Access Profiles', help: 'Everything a shared profile gives access to.' },
] as const;

function RemoveButton({ target, busy, onRemove }: { target: AutoApprovalRuleTarget; busy: boolean; onRemove: (t: AutoApprovalRuleTarget) => void }) {
  return (
    <Button variant="secondary" className="!px-3" aria-label={`Remove ${target.name || target.id}`} title="Remove" disabled={busy} onClick={() => onRemove(target)}>
      <Trash2 size={15} />
    </Button>
  );
}

function TypeBadge({ target }: { target: AutoApprovalRuleTarget }) {
  return <SmallBadge variant="gray"><span className="inline-flex">{TARGET_META[target.type].icon}</span>{TARGET_META[target.type].label}</SmallBadge>;
}

function BlockedCards({ table, busy, onRemove }: { table: Table<AutoApprovalRuleTarget>; busy: boolean; onRemove: (t: AutoApprovalRuleTarget) => void }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: target }) => (
        <div key={`${target.type}-${target.id}`} className="flex min-w-0 items-start justify-between gap-3 rounded-lg border border-nb-gray-900 bg-white p-3 dark:bg-nb-gray-940">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="break-words text-sm font-medium text-nb-gray-100">{target.name || target.id}</span>
            <TypeBadge target={target} />
            {alsoBlocks(target.type) && <span className="text-[0.76rem] text-nb-gray-400">Also blocks: {alsoBlocks(target.type)}</span>}
          </div>
          <RemoveButton target={target} busy={busy} onRemove={onRemove} />
        </div>
      ))}
    </div>
  );
}

function BlockTargetsModal({ busy, onSubmit, onClose }: { busy: boolean; onSubmit: (targets: GrantTarget[]) => Promise<void>; onClose: () => void }) {
  const [targets, setTargets] = useState<GrantTarget[]>([]);
  const { error, run } = useSubmit(() => onSubmit(targets));
  return (
    <EditorModal
      icon={<Ban size={18} />}
      title="Add Blocked Targets"
      description="Nobody can request these. Approvers can still add them."
      busy={busy}
      error={error}
      submitLabel="Add"
      submitDisabled={!targets.length}
      onSubmit={run}
      onClose={onClose}
      testId="block-targets-modal"
    >
      <FormField label="Targets" help="Pick one or more resources, networks or access profiles.">
        <TargetSearch wholeOnly chosen={targets} onPick={(t) => setTargets((prev) => addUniqueTarget(prev, t))} />
        <TargetChipList targets={targets} onRemove={(i) => setTargets((prev) => prev.filter((_, idx) => idx !== i))} toneOf={() => 'blocked'} />
      </FormField>
    </EditorModal>
  );
}

export function RequestLimitsPanel() {
  const limits = useRequestLimits();
  const save = useSaveRequestLimits();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [sorting, setSorting] = useLocalStorage<SortingState>('netbird-table-sort/request-limits', []);
  const blocked = useMemo(() => limits.data?.blocked || [], [limits.data]);

  const change = (next: RequestLimitsChange) => {
    setError('');
    save.mutate(next, { onError: (e) => setError(e.message || 'Failed to save') });
  };
  const remove = async (target: AutoApprovalRuleTarget) => {
    const ok = await confirm({
      title: 'Remove Blocked Target?',
      message: `People will be able to request ${target.name || target.id} again, unless another limit blocks it.`,
      confirmText: 'Remove',
    });
    if (ok) change({ unblock: [target] });
  };

  const columns = useMemo<ColumnDef<AutoApprovalRuleTarget>[]>(() => [
    {
      id: 'target',
      accessorFn: (t) => (t.name || t.id).toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Target</DataTableHeader>,
      cell: ({ row }) => <span className="text-sm font-medium text-nb-gray-100">{row.original.name || row.original.id}</span>,
    },
    {
      id: 'type',
      accessorFn: (t) => TARGET_META[t.type].label,
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Type</DataTableHeader>,
      cell: ({ row }) => <TypeBadge target={row.original} />,
    },
    {
      id: 'alsoBlocks',
      accessorFn: (t) => alsoBlocks(t.type),
      enableSorting: false,
      header: 'Also Blocks',
      cell: ({ row }) => <span className="text-sm text-nb-gray-400">{alsoBlocks(row.original.type) || '-'}</span>,
    },
    {
      id: 'actions',
      accessorKey: 'id',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => (
        <div className="flex justify-end pr-4"><RemoveButton target={row.original} busy={save.isPending} onRemove={(t) => void remove(t)} /></div>
      ),
    },
  ], [save.isPending]);

  if (limits.error && !limits.data) {
    return (
      <LoadErrorCallout
        error={limits.error}
        noun="the request limits"
        onRetry={() => void limits.refetch()}
        retrying={limits.isFetching}
        testId="request-limits"
      />
    );
  }

  return (
    <div className="flex flex-col gap-10 pt-2" data-testid="request-limits">
      {error && (
        <div className="p-default">
          <Callout variant="error" data-testid="request-limits-error">{error}</Callout>
        </div>
      )}

      <section className="p-default">
        <h2 className="flex items-center gap-2 text-lg"><SlidersHorizontal size={17} className="text-netbird" />What Can Be Requested</h2>
        <Paragraph className="text-sm">Single resources can always be requested, unless you block them below.</Paragraph>
        <div className="mt-4 flex max-w-2xl flex-col gap-3">
          {SWITCHES.map(({ key, label, help }) => (
            <FancyToggleSwitch
              key={key}
              value={!!limits.data?.[key]}
              onChange={(on) => change({ [key]: on })}
              label={label}
              helpText={help}
              disabled={!limits.data || save.isPending}
              data-testid={`request-limits-${key}`}
            />
          ))}
        </div>
      </section>

      <section>
        <div className="p-default flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg"><Ban size={17} className="text-netbird" />Blocked Targets</h2>
            <Paragraph className="text-sm">Nobody can request these. Approvers can still add them.</Paragraph>
          </div>
          <Button variant="primary" className="shrink-0" disabled={!limits.data} onClick={() => setAdding(true)} data-testid="add-blocked-targets">
            <PlusCircle size={16} /> Add Targets
          </Button>
        </div>
        <DataTable
          uniqueKey="request-limits-blocked"
          text="Blocked Targets"
          data={blocked}
          columns={columns}
          isLoading={limits.isPending}
          inset={false}
          sorting={sorting}
          setSorting={setSorting}
          initialPageSize={25}
          showSearchAndFilters={false}
          keepFiltersInLocalStorage={false}
          paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-6 flex-wrap gap-4"
          mobileRows={(table) => <BlockedCards table={table} busy={save.isPending} onRemove={(t) => void remove(t)} />}
          getStartedCard={(
            <GetStartedTest
              icon={<SquareIcon icon={<Ban size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
              title="No Blocked Targets"
              description="Add networks, resources or access profiles that nobody should be able to request."
            />
          )}
        />
      </section>

      {adding && (
        <BlockTargetsModal
          busy={save.isPending}
          onSubmit={async (targets) => {
            await save.mutateAsync({ block: targets.map(({ type, id, name }) => ({ type, id, name })) });
            setAdding(false);
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}
