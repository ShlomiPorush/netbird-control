import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Rows3, FolderGit2, Layers3, Users as UsersIcon, MonitorSmartphone, ShieldCheck, Route as RouteIcon, Server, Globe, KeyRound, Trash2, Filter, ChevronsUpDown, ChevronRight, Activity, RefreshCw, Plus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useGroups } from '@/lib/queries';
import { useDeleteGroup, useBulkDeleteGroups, useCreateGroup, useNetbirdRefresh } from '@/lib/mutations';
import { useQueryClient } from '@tanstack/react-query';
import { useConfirm } from '@/contexts/ConfirmContext';
import { useViewer } from '@/contexts/ViewerContext';
import { useTableSort } from '@/lib/useTableSort';
import type { NbGroup } from '@/lib/types';
import { SearchInput, Badge, Button, IconButton, Checkbox, EmptyState, LoadingState, Table, THead, Th, SortTh, TBody, Tr, Td, PageHeader, Pagination, RowMenu, MenuItem, Modal, Field, Input } from '@/components/ui';
import { ToolbarMenu } from '@/components/logs/toolbar';
import { ROWS_PER_PAGE_OPTIONS } from '@/lib/useClientPagination';
import { IssuedChip } from '@/components/groups/IssuedChip';

export default function Groups() {
  const { tenantAdmin } = useViewer();
  const [creatingGroup, setCreatingGroup] = useState(false);
  const count = useGroups().data?.length;

  return (
    <div className="nb-legacy p-default py-6">
      <div className="flex items-start justify-between gap-4">
        <PageHeader
          title={count != null ? `${count} Groups` : 'Groups'}
          description="Organize peers, users and resources into groups to manage access."
        />
        {tenantAdmin && (
          <Button variant="primary" onClick={() => setCreatingGroup(true)}><Plus size={15} /> Create Group</Button>
        )}
      </div>
      <GroupsTab />
      {creatingGroup && <CreateGroupModal onClose={() => setCreatingGroup(false)} />}
    </div>
  );
}

function CreateGroupModal({ onClose }: { onClose: () => void }) {
  const create = useCreateGroup();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const submit = async () => {
    if (!name.trim() || create.isPending) return;
    setError('');
    try { await create.mutateAsync(name.trim()); onClose(); }
    catch (e) { setError((e as Error).message); }
  };
  return (
    <Modal open onClose={onClose} size="sm" icon={<FolderGit2 size={18} />}
      title="Create Group" subtitle="Create a group to manage and organize access in your network."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={!name.trim() || create.isPending}>
            <Plus size={15} /> {create.isPending ? 'Creating…' : 'Create Group'}
          </Button>
        </div>
      }>
      <Field label="Name" hint="Set an easily identifiable name for your group">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Developers" autoFocus
          onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
      </Field>
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </Modal>
  );
}

function RefreshButton({ keys }: { keys: string[] }) {
  const qc = useQueryClient();
  const refresh = useNetbirdRefresh();
  return (
    <IconButton title="Refresh" className="h-[42px] w-[42px]" onClick={async () => {
      await refresh.mutateAsync().catch(() => { });
      keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    }}>
      <RefreshCw size={15} className={cn(refresh.isPending && 'animate-spin')} />
    </IconButton>
  );
}

function CountChip({ icon, count }: { icon: React.ReactNode; count: number }) {
  return (
    <Badge tone="gray" icon={icon} className={cn('tabular-nums', count === 0 && 'opacity-40')}>{count}</Badge>
  );
}

const COUNT_COLS: { key: keyof NbGroup; icon: LucideIcon; label: string }[] = [
  { key: 'users_count', icon: UsersIcon, label: 'Users' },
  { key: 'peers_count', icon: MonitorSmartphone, label: 'Peers' },
  { key: 'policies_count', icon: ShieldCheck, label: 'Policies' },
  { key: 'resources_count', icon: Layers3, label: 'Network Resources' },
  { key: 'routes_count', icon: RouteIcon, label: 'Network Routes' },
  { key: 'nameservers_count', icon: Server, label: 'Nameservers' },
  { key: 'zones_count', icon: Globe, label: 'Zones' },
  { key: 'setup_keys_count', icon: KeyRound, label: 'Setup Keys' },
];

function inUse(g: NbGroup) {
  return COUNT_COLS.some((c) => (g[c.key] as number) > 0);
}

const REF_COLS: (keyof NbGroup)[] = ['policies_count', 'resources_count', 'routes_count', 'nameservers_count', 'zones_count', 'setup_keys_count'];
function referencedCount(g: NbGroup) {
  return REF_COLS.reduce((n, k) => n + ((g[k] as number) || 0), 0);
}

type UsageF = 'all' | 'used' | 'unused';

function deletable(g: NbGroup) {
  return g.name !== 'All' && referencedCount(g) === 0;
}

function GroupsTab() {
  const navigate = useNavigate();
  const { data, isLoading } = useGroups();
  const del = useDeleteGroup();
  const bulkDel = useBulkDeleteGroups();
  const confirm = useConfirm();
  const canBulk = useViewer().isAdmin;
  const [search, setSearch] = useState('');
  const [usage, setUsage] = useState<UsageF>('all');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const list = data || [];

  const onDelete = async (g: NbGroup) => {
    const extra = (g.peers_count || g.users_count)
      ? ` It will be unassigned from ${g.peers_count} peer(s) and ${g.users_count} user(s).`
      : '';
    const ok = await confirm({
      title: 'Delete group?',
      message: `"${g.name}" will be permanently removed from NetBird.${extra} This can't be undone.`,
      confirmText: 'Delete',
    });
    if (ok) {
      try { await del.mutateAsync(g.id); }
      catch (e) { await confirm({ title: 'Delete failed', message: (e as Error).message, confirmText: 'OK' }); }
    }
  };

  const rows = useMemo(() => {
    const q = search.toLowerCase().trim();
    return list.filter((g) => {
      if (usage === 'used' && !inUse(g)) return false;
      if (usage === 'unused' && inUse(g)) return false;
      return !q || g.name.toLowerCase().includes(q);
    });
  }, [list, search, usage]);

  const { sorted, state } = useTableSort(rows, {
    name: (g) => g.name,
    ...Object.fromEntries(COUNT_COLS.map((c) => [c.key, (g: NbGroup) => g[c.key]])),
  });

  useEffect(() => { setPage(1); setSelected(new Set()); }, [search, usage, perPage]);

  const totalPages = Math.max(Math.ceil(sorted.length / perPage), 1);
  const pageRows = useMemo(() => sorted.slice((page - 1) * perPage, page * perPage), [sorted, page, perPage]);

  const selectableIds = useMemo(() => pageRows.filter(deletable).map((g) => g.id), [pageRows]);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const someSelected = selectableIds.some((id) => selected.has(id));
  const toggleAll = () => setSelected((prev) => {
    const next = new Set(prev);
    if (allSelected) selectableIds.forEach((id) => next.delete(id));
    else selectableIds.forEach((id) => next.add(id));
    return next;
  });
  const toggleOne = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const onBulkDelete = async () => {
    const ids = [...selected];
    if (!ids.length) return;
    const ok = await confirm({
      title: `Delete ${ids.length} group${ids.length === 1 ? '' : 's'}?`,
      message: `${ids.length} selected group${ids.length === 1 ? '' : 's'} will be permanently removed from NetBird. This can't be undone.`,
      confirmText: 'Delete',
    });
    if (!ok) return;
    try {
      const res = await bulkDel.mutateAsync(ids);
      setSelected(new Set());
      if (res?.failed?.length) {
        await confirm({ title: `${res.failed.length} couldn’t be deleted`, message: res.failed.map((f) => `• ${f.error}`).join('\n'), confirmText: 'OK' });
      }
    } catch (e) { await confirm({ title: 'Delete failed', message: (e as Error).message, confirmText: 'OK' }); }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <SearchInput value={search} onChange={setSearch} placeholder="Search group by name…" />
        <UsageFilter value={usage} onChange={setUsage} />
        {usage !== 'all' && <button onClick={() => setUsage('all')} className="text-[0.8rem] text-netbird hover:underline">Clear</button>}
        <div className="ml-auto flex items-center gap-3">
          <ToolbarMenu icon={<Rows3 size={15} />} label={`${perPage} rows per page`} value={String(perPage)} onChange={(v) => setPerPage(Number(v))} options={ROWS_PER_PAGE_OPTIONS} align="end" width={185} />
          <RefreshButton keys={['groups']} />
        </div>
      </div>

      {canBulk && selected.size > 0 && (
        <div className="flex items-center gap-3 mb-3 px-3 py-2 rounded-md border border-netbird/30 bg-netbird/5">
          <span className="text-sm font-medium text-nb-gray-700 dark:text-nb-gray-200">{selected.size} selected</span>
          <Button variant="danger" size="sm" onClick={onBulkDelete} disabled={bulkDel.isPending}>
            <Trash2 size={14} /> {bulkDel.isPending ? 'Deleting…' : `Delete ${selected.size}`}
          </Button>
          <button onClick={() => setSelected(new Set())} className="text-[0.8rem] text-nb-gray-500 hover:underline">Clear</button>
        </div>
      )}

      {isLoading ? <LoadingState /> : !rows.length ? (
        <EmptyState title="No Groups" hint={search || usage !== 'all' ? 'No groups match your filters.' : 'Groups are loaded from the NetBird API.'} icon={<FolderGit2 size={22} />} />
      ) : (
        <>
          <div className="hidden md:block">
          <Table>
            <THead>
              {canBulk && (
                <Th className="w-10 pl-2">
                  <input
                    type="checkbox"
                    aria-label="Select all deletable groups"
                    ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
                    checked={allSelected}
                    onChange={toggleAll}
                    disabled={!selectableIds.length}
                    className="h-4 w-4 align-middle rounded-sm border-nb-gray-300 dark:border-nb-gray-700 accent-netbird focus:ring-netbird/40 disabled:opacity-40"
                  />
                </Th>
              )}
              <SortTh label="Name" sortKey="name" state={state} />
              {COUNT_COLS.map((c) => {
                const Icon = c.icon;
                return <SortTh key={c.key} sortKey={c.key} state={state} align="center" className="text-center"
                  label={<span title={c.label} className="inline-flex"><Icon size={13} /></span>} />;
              })}
              <Th className="w-10">{''}</Th>
            </THead>
            <TBody>
              {pageRows.map((g) => (
                <Tr key={g.id} onClick={() => navigate(`/groups/${encodeURIComponent(g.id)}`)} className={selected.has(g.id) ? 'bg-netbird/6!' : undefined}>
                  {canBulk && (
                    <Td className="pl-2" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selected.has(g.id)}
                        disabled={!deletable(g)}
                        onChange={() => toggleOne(g.id)}
                        title={deletable(g) ? undefined : (g.name === 'All' ? 'The “All” group can’t be deleted' : 'In use - remove its references first')}
                      />
                    </Td>
                  )}
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <span className="grid place-items-center h-7 w-7 rounded-md bg-nb-gray-100 dark:bg-nb-gray-900 text-nb-gray-500 shrink-0">
                        <FolderGit2 size={14} />
                      </span>
                      <span className="text-sm text-nb-gray-800 dark:text-nb-gray-200 truncate">{g.name}</span>
                      <IssuedChip issued={g.issued} />
                      <span className={cn('h-2 w-2 rounded-full shrink-0', inUse(g) ? 'bg-green-500' : 'bg-nb-gray-300 dark:bg-nb-gray-700')} title={inUse(g) ? 'In use' : 'Unused'} />
                    </div>
                  </Td>
                  {COUNT_COLS.map((c) => {
                    const Icon = c.icon;
                    return <Td key={c.key} className="text-center"><CountChip icon={<Icon size={11} />} count={g[c.key] as number} /></Td>;
                  })}
                  <Td className="text-right" onClick={(e) => e.stopPropagation()}>
                    <GroupRowMenu g={g} onDelete={() => onDelete(g)} />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          </div>

          <div className="md:hidden flex flex-col gap-2.5">
            {pageRows.map((g) => (
              <div key={g.id} onClick={() => navigate(`/groups/${encodeURIComponent(g.id)}`)}
                className={cn('rounded-lg border bg-white dark:bg-nb-gray-950 p-3.5 cursor-pointer active:bg-nb-gray-50 dark:active:bg-nb-gray-900/40 transition-colors',
                  selected.has(g.id) ? 'border-netbird/40 bg-netbird/6!' : 'border-nb-gray-200 dark:border-nb-gray-800')}>
                <div className="flex items-center gap-2.5">
                  {canBulk && (
                    <span className="shrink-0" onClick={(e) => e.stopPropagation()}>
                      <Checkbox checked={selected.has(g.id)} disabled={!deletable(g)} onChange={() => toggleOne(g.id)}
                        title={deletable(g) ? undefined : (g.name === 'All' ? 'The “All” group can’t be deleted' : 'In use - remove its references first')} />
                    </span>
                  )}
                  <span className="grid place-items-center h-7 w-7 rounded-md bg-nb-gray-100 dark:bg-nb-gray-900 text-nb-gray-500 shrink-0"><FolderGit2 size={14} /></span>
                  <span className="flex-1 text-sm font-medium text-nb-gray-800 dark:text-nb-gray-100 truncate">{g.name}</span>
                  <IssuedChip issued={g.issued} />
                  <span className={cn('h-2 w-2 rounded-full shrink-0', inUse(g) ? 'bg-green-500' : 'bg-nb-gray-300 dark:bg-nb-gray-700')} />
                  <div className="shrink-0 -mr-1" onClick={(e) => e.stopPropagation()}><GroupRowMenu g={g} onDelete={() => onDelete(g)} /></div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {COUNT_COLS.filter((c) => (g[c.key] as number) > 0).map((c) => {
                    const Icon = c.icon;
                    return <Badge key={c.key} tone="gray" icon={<Icon size={11} />}>{g[c.key] as number} {c.label}</Badge>;
                  })}
                  {!inUse(g) && <span className="text-[0.78rem] text-nb-gray-500">Unused</span>}
                </div>
              </div>
            ))}
          </div>
          <Pagination page={page} totalPages={totalPages} onPage={setPage} total={rows.length} label="groups" />
        </>
      )}
    </div>
  );
}

function UsageFilter({ value, onChange }: { value: UsageF; onChange: (v: UsageF) => void }) {
  const [open, setOpen] = useState(false);
  const opts: { v: UsageF; label: string; dot: string }[] = [
    { v: 'all', label: 'All', dot: 'bg-nb-gray-400' },
    { v: 'used', label: 'Used', dot: 'bg-green-500' },
    { v: 'unused', label: 'Unused', dot: 'bg-nb-gray-500 dark:bg-nb-gray-600' },
  ];
  return (
    <div className="relative">
      <Button variant="secondary" onClick={() => setOpen((o) => !o)}>
        <Filter size={16} /> Filters
        {value !== 'all' && <span className="ml-0.5 inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-netbird text-white text-[0.65rem] font-semibold">1</span>}
        <ChevronsUpDown size={14} />
      </Button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-1.5 z-50 w-44 rounded-md border border-nb-gray-200 dark:border-nb-gray-800 bg-white dark:bg-nb-gray-950 shadow-xl p-1.5">
            <div className="group/usage relative">
              <button className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-sm text-sm text-nb-gray-700 dark:text-nb-gray-200 hover:bg-nb-gray-100 dark:hover:bg-nb-gray-900">
                <span className="flex items-center gap-2"><Activity size={14} className="text-nb-gray-400" /> Usage</span>
                <ChevronRight size={14} className="text-nb-gray-400" />
              </button>
              <div className="invisible opacity-0 group-hover/usage:visible group-hover/usage:opacity-100 transition-opacity absolute left-full top-0 z-50 w-40 rounded-md border border-nb-gray-200 dark:border-nb-gray-800 bg-white dark:bg-nb-gray-950 shadow-xl p-1.5">
                {opts.map((o) => (
                  <button key={o.v} onClick={() => { onChange(o.v); setOpen(false); }}
                    className={cn('flex items-center gap-2 w-full text-left px-2.5 py-1.5 rounded-sm text-sm', value === o.v ? 'bg-netbird/10 text-netbird' : 'text-nb-gray-600 dark:text-nb-gray-300 hover:bg-nb-gray-100 dark:hover:bg-nb-gray-900')}>
                    <span className={cn('h-2 w-2 rounded-full', o.dot)} /> {o.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function GroupRowMenu({ g, onDelete }: { g: NbGroup; onDelete: () => void }) {
  const isAll = g.name === 'All';
  const refs = referencedCount(g);
  const blocked = isAll || refs > 0;
  const reason = isAll
    ? 'The “All” group can’t be deleted.'
    : `In use by ${refs} policy / route / DNS reference${refs === 1 ? '' : 's'}. Remove those first.`;

  return (
    <RowMenu width={240}>
      {(close) => (
        blocked ? (
          <div className="px-2.5 py-2">
            <div className="flex items-center gap-2 text-sm text-nb-gray-400"><Trash2 size={14} /> Can’t delete</div>
            <p className="mt-1 text-[0.76rem] leading-snug text-nb-gray-500">{reason}</p>
          </div>
        ) : (
          <MenuItem icon={<Trash2 size={14} />} danger onClick={() => { close(); onDelete(); }}>Delete group</MenuItem>
        )
      )}
    </RowMenu>
  );
}
