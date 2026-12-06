import { useMemo, useState } from 'react';
import { Loader2, Network as NetworkIcon } from 'lucide-react';
import { Checkbox } from '@nb/components/Checkbox';
import { Input } from '@nb/components/Input';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import { FormField } from '@/components/access/AccessFormParts';
import { EditorModal, useSubmit } from '@/components/forms/EditorModal';
import { ScopeNetworksField, useNetworkRefs } from '@/components/operations/BlocklistEntryModal';
import { addressBlockedForNetwork } from '@/lib/blocklist';
import { ENFORCE_OPTIONS, SCOPE_OPTIONS, type BlocklistScope } from '@/lib/blocklistView';
import { useBulkAddBlocklist } from '@/lib/mutations';
import { useNetworkDetail } from '@/lib/queries';
import type { BlocklistEnforce, BlocklistEntry } from '@/lib/types';

const trimmedSet = (list: string[] | undefined) => new Set((list || []).map((a) => a.trim()).filter(Boolean));

function LinkButton({ onClick, children, accent }: { onClick: () => void; children: string; accent?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('text-xs hover:underline', accent ? 'text-netbird' : 'text-nb-gray-400 hover:text-nb-gray-200')}
    >
      {children}
    </button>
  );
}

function Notice({ children, tone = 'muted' }: { children: string; tone?: 'muted' | 'error' }) {
  return (
    <div className={cn(
      'rounded-md border border-dashed px-4 py-5 text-center text-sm',
      tone === 'error' ? 'border-red-500/30 text-red-700 dark:text-red-400' : 'border-nb-gray-800 text-nb-gray-400',
    )}>
      {children}
    </div>
  );
}

export function AddFromNetworkModal({ entries, onClose, initialNetworkId, initialAddresses }: {
  entries: BlocklistEntry[];
  onClose: () => void;
  initialNetworkId?: string;
  initialAddresses?: string[];
}) {
  const bulk = useBulkAddBlocklist();
  const netRefs = useNetworkRefs();
  const [netId, setNetId] = useState(initialNetworkId || '');
  const detail = useNetworkDetail(netId || undefined);
  const initialSet = useMemo(() => trimmedSet(initialAddresses), [initialAddresses]);
  const [selected, setSelected] = useState<Set<string>>(() => trimmedSet(initialAddresses));
  const [onlyPicked, setOnlyPicked] = useState(initialSet.size > 0);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<BlocklistScope>('all');
  const [nets, setNets] = useState<string[]>([]);
  const [enforce, setEnforce] = useState<BlocklistEnforce>('none');
  const [note, setNote] = useState('');

  const resources = useMemo(() => (detail.data?.resources || []).filter((r) => (r.address || '').trim()), [detail.data]);
  const blockedBy = useMemo(() => {
    const m = new Map<string, string>();
    if (!netId) return m;
    for (const r of resources) {
      const hit = addressBlockedForNetwork(r.address!, netId, entries);
      if (hit) m.set(r.id, hit);
    }
    return m;
  }, [resources, netId, entries]);
  const blockedAddrs = useMemo(
    () => new Set(resources.filter((r) => blockedBy.has(r.id)).map((r) => r.address!.trim())),
    [resources, blockedBy],
  );
  const visible = useMemo(() => {
    const base = onlyPicked ? resources.filter((r) => initialSet.has(r.address!.trim())) : resources;
    const q = query.toLowerCase().trim();
    if (!q) return base;
    return base.filter((r) => r.address!.toLowerCase().includes(q) || (r.name || '').toLowerCase().includes(q));
  }, [resources, query, onlyPicked, initialSet]);
  const selectable = visible.filter((r) => !blockedBy.has(r.id));
  const allOn = selectable.length > 0 && selectable.every((r) => selected.has(r.address!.trim()));
  const chosen = [...selected].filter((a) => !blockedAddrs.has(a));

  const pickNetwork = (id: string) => {
    setNetId(id);
    setSelected(new Set());
    setQuery('');
    setOnlyPicked(false);
    setNets((prev) => (scope === 'all' ? prev : [id]));
  };
  const pickScope = (v: string) => {
    const next = v as BlocklistScope;
    setScope(next);
    if (next !== 'all' && !nets.length && netId) setNets([netId]);
  };
  const toggle = (address: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(address)) n.delete(address);
    else n.add(address);
    return n;
  });
  const toggleShown = () => setSelected((prev) => {
    const n = new Set(prev);
    for (const r of selectable) {
      const a = r.address!.trim();
      if (allOn) n.delete(a);
      else n.add(a);
    }
    return n;
  });

  const { error, run } = useSubmit(async () => {
    if (!chosen.length) throw new Error('Select at least one address.');
    if (scope !== 'all' && !nets.length) throw new Error('Select at least one network for this scope.');
    await bulk.mutateAsync({ values: chosen, note: note.trim(), scope, networks: scope === 'all' ? [] : nets, enforce });
    onClose();
  });

  const shownLabel = query.trim() || onlyPicked ? 'Shown' : 'Selection';

  return (
    <EditorModal
      icon={<NetworkIcon size={18} />}
      title="Block Addresses From A Network"
      description="Pick existing resource addresses and add them all to the blocklist."
      busy={bulk.isPending}
      error={error}
      submitLabel={chosen.length ? `Block ${chosen.length} Address${chosen.length === 1 ? '' : 'es'}` : 'Block Addresses'}
      submitDisabled={!chosen.length}
      onSubmit={run}
      onClose={onClose}
      testId="blocklist-from-network-modal"
    >
      <FormField label="Network" help="Choose the network whose resources you want to pick from.">
        <SelectDropdown
          value={netId}
          onChange={pickNetwork}
          options={netRefs.map((n) => ({ value: n.id, label: n.name }))}
          placeholder="Select a network..."
          showSearch
        />
      </FormField>

      {netId && (detail.isLoading ? (
        <div className="flex items-center justify-center gap-2.5 py-8 text-sm text-nb-gray-400">
          <Loader2 size={16} className="animate-spin" /> Loading resources...
        </div>
      ) : detail.isError || detail.data?.resourcesListed === false ? (
        <Notice tone="error">The resources of this network couldn't be loaded. Close this and try again.</Notice>
      ) : !resources.length ? (
        <Notice>This network has no resources with an address.</Notice>
      ) : (
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
            <FormField label="Resources" help="Already-blocked addresses are shown but can't be selected again.">{null}</FormField>
            <div className="flex items-center gap-3 shrink-0 pb-1">
              {initialSet.size > 0 && netId === initialNetworkId && (
                <LinkButton onClick={() => setOnlyPicked((v) => !v)}>
                  {onlyPicked ? `Show All Resources (${resources.length})` : `Show Picked Only (${initialSet.size})`}
                </LinkButton>
              )}
              <LinkButton accent onClick={toggleShown}>
                {allOn ? `Clear ${shownLabel}` : `Select All (${selectable.length})`}
              </LinkButton>
            </div>
          </div>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by address or name..." aria-label="Search resources" />
          {!visible.length ? (
            <Notice>{`No resources match "${query.trim()}".`}</Notice>
          ) : (
            <div className="max-h-[36vh] overflow-y-auto rounded-md border border-nb-gray-900 divide-y divide-nb-gray-900" data-testid="blocklist-resource-list">
              {visible.map((r) => {
                const addr = r.address!.trim();
                const already = blockedBy.get(r.id);
                const on = selected.has(addr) && !already;
                return (
                  <label
                    key={r.id}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2 min-w-0',
                      already ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-nb-gray-900/40',
                      on && 'bg-netbird/5',
                    )}
                  >
                    <Checkbox checked={on} onCheckedChange={() => !already && toggle(addr)} disabled={!!already} />
                    <span className="font-mono text-xs text-nb-gray-100 min-w-0 truncate">{addr}</span>
                    <span className="text-xs text-nb-gray-400 min-w-0 truncate flex-1">{r.name || '-'}</span>
                    {r.enabled === false && <SmallBadge variant="gray">Disabled</SmallBadge>}
                    {already && (
                      <span title={`Matches "${already}"`}>
                        <SmallBadge variant="yellow">Already Blocked</SmallBadge>
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </div>
      ))}

      <FormField label="Apply To" help="Where the new blocklist entries apply. Default is every network, not just the one you picked from.">
        <SelectDropdown value={scope} onChange={pickScope} options={SCOPE_OPTIONS} />
      </FormField>
      {scope !== 'all' && <ScopeNetworksField scope={scope} options={netRefs} ids={nets} onChange={setNets} />}
      <FormField
        label="Existing Resources"
        help="What to do with resources that already exist and match. Applied only when you run Enforce On Existing."
      >
        <SelectDropdown value={enforce} onChange={(v) => setEnforce(v as BlocklistEnforce)} options={ENFORCE_OPTIONS} />
      </FormField>
      <FormField label="Note (Optional)">
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why are these blocked? (shared by all entries)" aria-label="Note" />
      </FormField>
      {enforce !== 'none' && (
        <p className={cn('text-sm', enforce === 'delete' ? 'text-red-700 dark:text-red-400' : 'text-yellow-600 dark:text-yellow-400')}>
          {enforce === 'delete'
            ? 'Deleting removes matching resources from NetBird permanently - including the ones you just picked.'
            : 'Disabling will also affect the resources you just picked, once you run Enforce On Existing.'}
        </p>
      )}
    </EditorModal>
  );
}
