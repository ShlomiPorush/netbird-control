import { useMemo, useState } from 'react';
import type { ColumnDef, SortingState, Table } from '@tanstack/react-table';
import { CalendarClock, MoreVertical, Pencil, PlusCircle, Trash2 } from 'lucide-react';
import Button from '@nb/components/Button';
import ButtonGroup from '@nb/components/ButtonGroup';
import { Callout } from '@nb/components/Callout';
import { Checkbox } from '@nb/components/Checkbox';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@nb/components/DropdownMenu';
import { Input } from '@nb/components/Input';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import Paragraph from '@nb/components/Paragraph';
import SquareIcon from '@nb/components/SquareIcon';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import DataTableRefreshButton from '@nb/components/table/DataTableRefreshButton';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { useLocalStorage } from '@nb/hooks/useLocalStorage';
import { SmallBadge, TargetsCell, TwoLines } from '@/components/access/AccessCells';
import {
  FormField, TargetChipList, TargetSearchField, UserPicker, useUserChoices,
} from '@/components/access/AccessFormParts';
import { LoadErrorCallout } from '@/components/common/LoadErrorCallout';
import { useConfirm } from '@/contexts/ConfirmContext';
import {
  addUniqueTarget, DAY_LABELS, daysLabel, recurringDeleteMessage, recurringStatusSortKey, scheduleSortKey, targetNames,
} from '@/lib/accessManagement';
import { useDeleteRecurring, useSaveRecurring } from '@/lib/mutations';
import { useRecurringAccess, useUsers } from '@/lib/queries';
import type { GrantTarget, RecurringAccessInput, RecurringAccessRule } from '@/lib/types';

type Handlers = {
  onEdit: (r: RecurringAccessRule) => void;
  onDelete: (r: RecurringAccessRule) => void;
};

function RuleActions({ r, onEdit, onDelete }: { r: RecurringAccessRule } & Handlers) {
  const [open, setOpen] = useState(false);
  const pick = (run: () => void) => () => { setOpen(false); run(); };
  return (
    <div className="flex justify-end pr-4" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
          <Button variant="secondary" className="!px-3" aria-label={`Actions for ${r.userLabel}'s recurring access`} data-testid="recurring-actions">
            <MoreVertical size={16} className="shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto" align="end">
          <DropdownMenuItem onClick={pick(() => onEdit(r))} data-testid="recurring-edit">
            <div className="flex gap-3 items-center"><Pencil size={14} className="shrink-0" />Edit</div>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={pick(() => onDelete(r))} variant="danger" data-testid="recurring-delete">
            <div className="flex gap-3 items-center"><Trash2 size={14} className="shrink-0" />Delete</div>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function ScheduleCell({ r }: { r: RecurringAccessRule }) {
  return (
    <div className="whitespace-nowrap">
      <span className="text-sm text-nb-gray-200">{daysLabel(r.days)}</span>
      <span className="text-sm text-nb-gray-400"> · {r.startTime}-{r.endTime}</span>
      {r.validUntil && <span className="block text-[0.76rem] text-nb-gray-400">until {r.validUntil}</span>}
    </div>
  );
}

function StatusCell({ r }: { r: RecurringAccessRule }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <SmallBadge variant={r.enabled ? 'green' : 'gray'}>{r.enabled ? 'Enabled' : 'Disabled'}</SmallBadge>
      {r.activeGrantId != null && <SmallBadge variant="yellow">Active Now</SmallBadge>}
    </div>
  );
}

function recurringColumns(handlers: Handlers): ColumnDef<RecurringAccessRule>[] {
  return [
    {
      id: 'user',
      accessorFn: (r) => (r.userLabel || '').toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>User</DataTableHeader>,
      cell: ({ row }) => <TwoLines className="max-w-[220px]" top={row.original.userLabel} bottom={row.original.note} />,
    },
    {
      id: 'targets',
      accessorFn: (r) => targetNames(r.targets).toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Targets</DataTableHeader>,
      cell: ({ row }) => <TargetsCell targets={row.original.targets} />,
    },
    {
      id: 'schedule',
      accessorFn: scheduleSortKey,
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Schedule</DataTableHeader>,
      cell: ({ row }) => <ScheduleCell r={row.original} />,
    },
    {
      id: 'status',
      accessorFn: recurringStatusSortKey,
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>Status</DataTableHeader>,
      cell: ({ row }) => <StatusCell r={row.original} />,
    },
    {
      id: 'actions',
      accessorKey: 'id',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => <RuleActions r={row.original} {...handlers} />,
    },
  ];
}

export function RecurringPanel() {
  const { data, isPending, isFetching, error, refetch } = useRecurringAccess();
  const del = useDeleteRecurring();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<RecurringAccessRule | 'new' | null>(null);
  const [sorting, setSorting] = useLocalStorage<SortingState>('netbird-table-sort/temporary-access-recurring', []);
  const deleteRule = del.mutateAsync;

  const handlers = useMemo<Handlers>(() => ({
    onEdit: (r) => setEditing(r),
    onDelete: async (r) => {
      const ok = await confirm({ title: 'Delete Recurring Rule?', message: recurringDeleteMessage(r), confirmText: 'Delete' });
      if (!ok) return;
      try {
        await deleteRule(r.id);
      } catch (e) {
        await confirm({ title: 'Delete Failed', message: (e as Error).message, confirmText: 'OK' });
      }
    },
  }), [confirm, deleteRule]);
  const columns = useMemo(() => recurringColumns(handlers), [handlers]);
  const errorCallout = error
    ? <LoadErrorCallout error={error} noun="the recurring rules" onRetry={() => void refetch()} retrying={isFetching} testId="recurring-access" />
    : null;

  return (
    <>
      <div className="p-default pt-2 pb-4">
        <Paragraph className="text-sm max-w-2xl">
          Standing schedules - at every window start the user gets a normal temporary grant that expires at the
          window end (times follow the app&apos;s configured time zone).
        </Paragraph>
      </div>
      <DataTable
        uniqueKey="temporary-access-recurring"
        text="Recurring Rules"
        data={data}
        columns={columns}
        isLoading={isPending && !error}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        showSearchAndFilters={false}
        paginationPaddingClassName="px-4 sm:px-6 md:px-8 py-8 flex-wrap gap-4"
        onRowClick={(row, cell) => { if (cell !== 'actions') setEditing(row.original); }}
        aboveTable={(table) => (
          <>
            <div className="p-default flex flex-wrap items-center gap-3" data-testid="recurring-toolbar">
              <DataTableRowsPerPage table={table} disabled={!data?.length} />
              <DataTableRefreshButton onClick={() => void refetch()} isRefreshing={isFetching} />
              <div className="ml-auto">
                <Button variant="primary" onClick={() => setEditing('new')} data-testid="open-add-recurring">
                  <PlusCircle size={16} /> Add Rule
                </Button>
              </div>
            </div>
            {data && errorCallout}
          </>
        )}
        mobileRows={(table) => <RecurringCards table={table} handlers={handlers} />}
        getStartedCard={errorCallout ?? (
          <GetStartedTest
            icon={<SquareIcon icon={<CalendarClock size={20} className="text-nb-gray-200" />} color="gray" size="large" />}
            title="No Recurring Rules"
            description="e.g. give a contractor access every workday 9:00-17:00, granted and revoked automatically."
          />
        )}
      />
      {editing && <RecurringModal rule={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function RecurringCards({ table, handlers }: { table: Table<RecurringAccessRule>; handlers: Handlers }) {
  return (
    <div className="p-default flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: r }) => (
        <div
          key={r.id}
          role="button"
          tabIndex={0}
          onClick={() => handlers.onEdit(r)}
          onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) handlers.onEdit(r); }}
          className="min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 active:bg-nb-gray-930 p-3 cursor-pointer transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <TwoLines className="flex-1" top={r.userLabel} bottom={r.note} />
            <StatusCell r={r} />
            <div className="shrink-0 -mr-4">
              <RuleActions r={r} {...handlers} />
            </div>
          </div>
          <div className="mt-2 text-[0.82rem] text-nb-gray-400">
            {daysLabel(r.days)} · {r.startTime}-{r.endTime}{r.validUntil ? ` · until ${r.validUntil}` : ''}
          </div>
          <div className="mt-2"><TargetsCell targets={r.targets} /></div>
        </div>
      ))}
    </div>
  );
}

function RecurringModal({ rule, onClose }: { rule: RecurringAccessRule | null; onClose: () => void }) {
  const save = useSaveRecurring();
  const users = useUserChoices(useUsers().data);
  const [userId, setUserId] = useState(rule?.userId || '');
  const [targets, setTargets] = useState<GrantTarget[]>(rule?.targets || []);
  const [days, setDays] = useState<number[]>(rule?.days || [0, 1, 2, 3, 4]);
  const [startTime, setStartTime] = useState(rule?.startTime || '09:00');
  const [endTime, setEndTime] = useState(rule?.endTime || '17:00');
  const [validUntil, setValidUntil] = useState(rule?.validUntil || '');
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const [note, setNote] = useState(rule?.note || '');
  const [error, setError] = useState('');

  const toggleDay = (d: number) => setDays((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d]));

  const submit = async () => {
    if (!userId) { setError('Select a user.'); return; }
    if (!targets.length) { setError('Add at least one target.'); return; }
    if (!days.length) { setError('Pick at least one weekday.'); return; }
    setError('');
    const u = users.find((x) => x.id === userId);
    const payload: RecurringAccessInput = {
      userId, userLabel: u?.name || userId, userEmail: u?.email || '',
      targets, days, startTime, endTime, validUntil, enabled, note: note.trim(),
    };
    try {
      await save.mutateAsync({ id: rule?.id, payload });
      onClose();
    } catch (e) {
      setError('Failed: ' + (e as Error).message);
    }
  };

  return (
    <Modal open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
      <ModalContent maxWidthClass="max-w-2xl" data-testid="recurring-modal">
        <ModalHeader
          icon={<CalendarClock size={18} />}
          title={rule ? 'Edit Recurring Rule' : 'Add Recurring Rule'}
          description="A temporary grant is created at every window start and revoked at its end."
          color="netbird"
        />
        <div className="px-8 pb-6 flex flex-col gap-6 min-w-0">
          <FormField label="User">
            <UserPicker users={users} value={userId} onChange={setUserId} />
          </FormField>
          <FormField label="Targets" help="What the user may reach during each window - networks, resources, groups or access profiles.">
            <TargetSearchField chosen={targets} onPick={(t) => setTargets((p) => addUniqueTarget(p, t))} />
            <TargetChipList targets={targets} onRemove={(i) => setTargets((p) => p.filter((_, idx) => idx !== i))} />
          </FormField>
          <FormField label="Days" help="Weekdays the window applies to (app time zone).">
            <ButtonGroup className="self-start flex-wrap">
              {DAY_LABELS.map((label, d) => (
                <ButtonGroup.Button key={label} variant={days.includes(d) ? 'tertiary' : 'secondary'} onClick={() => toggleDay(d)}>
                  {label}
                </ButtonGroup.Button>
              ))}
            </ButtonGroup>
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="From">
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} aria-label="From" />
            </FormField>
            <FormField label="Until">
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} aria-label="Until" />
            </FormField>
          </div>
          <FormField label="Until Date (Optional)" help="Last day the rule applies (inclusive) - past it the rule stops and is disabled automatically. Empty = no end date.">
            <div className="w-48">
              <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} aria-label="Until date" />
            </div>
          </FormField>
          {rule && (
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex items-center gap-2.5 cursor-pointer select-none text-sm text-nb-gray-200">
                <Checkbox checked={enabled} onCheckedChange={(v) => setEnabled(v === true)} data-testid="recurring-enabled" />
                Enabled
              </label>
              {!enabled && rule.activeGrantId != null && (
                <span className="text-[0.78rem] text-amber-500">Disabling revokes the currently active window.</span>
              )}
            </div>
          )}
          <FormField label="Note (Optional)">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why / ticket #" />
          </FormField>
          {error && <Callout variant="error" data-testid="recurring-error">{error}</Callout>}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            <ModalClose asChild>
              <Button variant="secondary" disabled={save.isPending}>Cancel</Button>
            </ModalClose>
            <Button variant="primary" onClick={() => void submit()} disabled={save.isPending} data-testid="recurring-submit">
              {save.isPending ? 'Saving...' : rule ? 'Save Changes' : 'Create Rule'}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
