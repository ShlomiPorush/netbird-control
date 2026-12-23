import { useState, type ReactNode } from 'react';
import type { Column, ColumnDef, Row, SortingState, Table } from '@tanstack/react-table';
import { ArrowLeftRight, ArrowRight, ArrowUpRightIcon, Layers3Icon, PlusCircle, Share2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import CircleIcon from '@nb/assets/icons/CircleIcon';
import Badge from '@nb/components/Badge';
import Button from '@nb/components/Button';
import Card from '@nb/components/Card';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import { DataTableRowsPerPage } from '@nb/components/table/DataTableRowsPerPage';
import MultipleGroups from '@nb/components/ui/MultipleGroups';
import NoResults from '@nb/components/ui/NoResults';
import { GroupDetailsTableContainer } from '@nb/modules/groups/details/GroupDetailsTableContainer';
import { cn } from '@nb/utils/helpers';
import AccessControlModal from '@nb/modules/access-control/AccessControlModal';
import { formatMaybeDate } from '@/lib/logfmt';
import { usePolicies } from '@/lib/queries';
import type {
  GroupDetail, GroupNameserver, GroupPolicy, GroupResourceRef, GroupRoute, GroupSetupKey, GroupZone, Policy, PolicyGroupRef,
} from '@/lib/types';
import { GROUP_TAB_ICONS } from './groupIcons';
import type { GroupTab } from './groupRules';
import { SetupKeyCreateModal } from './SetupKeyCreateModal';

function stop(e: { stopPropagation: () => void }) {
  e.stopPropagation();
}

function header(label: string) {
  return function Header({ column }: { column: Column<any, unknown> }) {
    return <DataTableHeader column={column}>{label}</DataTableHeader>;
  };
}

function StatusBadge({ enabled }: { enabled: boolean }) {
  return enabled ? <Badge variant="green">Enabled</Badge> : <Badge variant="gray">Disabled</Badge>;
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[0.82rem] text-nb-gray-300 break-all">{children}</span>;
}

function Text({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return <span className={cn('text-sm break-words', strong ? 'font-medium text-nb-gray-100' : 'text-nb-gray-300')}>{children}</span>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 min-w-0">
      <span className="shrink-0 text-xs text-nb-gray-400">{label}</span>
      <span className="min-w-0 text-right text-sm text-nb-gray-300 break-words">{children}</span>
    </div>
  );
}

function ReferenceCards<T>({ table, onOpen, render }: {
  table: Table<T>;
  onOpen?: (item: T) => void;
  render: (item: T) => ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {table.getRowModel().rows.map((row) => {
        const open = onOpen ? () => onOpen(row.original) : undefined;
        return (
          <div
            key={row.id}
            role={open ? 'button' : undefined}
            tabIndex={open ? 0 : undefined}
            data-row-id={row.id}
            onClick={open}
            onKeyDown={open ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); } : undefined}
            className={cn(
              'min-w-0 rounded-lg border border-nb-gray-900 bg-white dark:bg-nb-gray-940 p-3 flex flex-col gap-2',
              open && 'cursor-pointer active:bg-nb-gray-930 transition-colors',
            )}
          >
            {render(row.original)}
          </div>
        );
      })}
    </div>
  );
}

function ReferenceTable<T extends { id: string }>({
  text, columns, data, initialSorting, searchPlaceholder, empty, action, onRowClick, ignoredCells, card,
}: {
  text: string;
  columns: ColumnDef<T>[];
  data: T[];
  initialSorting: SortingState;
  searchPlaceholder: string;
  empty: ReactNode;
  action?: ReactNode;
  onRowClick?: (item: T) => void;
  ignoredCells?: string[];
  card: (item: T) => ReactNode;
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  return (
    <GroupDetailsTableContainer>
      <DataTable
        wrapperComponent={Card}
        wrapperProps={{ className: 'mt-6 w-full max-md:border-0 max-md:bg-transparent' }}
        className="!block"
        minimal
        inset={false}
        tableClassName="mt-0"
        useRowId
        sorting={sorting}
        setSorting={setSorting}
        keepStateInLocalStorage={false}
        text={text}
        columns={columns}
        data={data}
        initialPageSize={25}
        showResetFilterButton={false}
        searchPlaceholder={searchPlaceholder}
        noResultsTitle={`No ${text}`}
        noResultsDescription={`No ${text.toLowerCase()} match your search.`}
        paginationPaddingClassName="px-0 pt-8 flex-wrap gap-4"
        onRowClick={onRowClick ? (row: Row<T>, cell: string) => {
          if (ignoredCells?.includes(cell)) return;
          onRowClick(row.original);
        } : undefined}
        mobileRows={(table) => <ReferenceCards table={table} onOpen={onRowClick} render={card} />}
        getStartedCard={empty}
        rightSide={() => data.length > 0 && action ? <div className="ml-auto flex items-center">{action}</div> : null}
      >
        {(table) => <DataTableRowsPerPage table={table} disabled={data.length === 0} />}
      </DataTable>
    </GroupDetailsTableContainer>
  );
}

function EmptyCard({ tab, title, description, action }: {
  tab: GroupTab;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <NoResults
      className="py-4"
      title={title}
      description={description}
      icon={<span className="text-nb-gray-300 [&_svg]:fill-nb-gray-300">{GROUP_TAB_ICONS[tab](20)}</span>}
    >
      {action && <div className="flex items-center justify-center mt-4">{action}</div>}
    </NoResults>
  );
}

function GroupList({ items, tab }: { items: PolicyGroupRef[]; tab: 'peers' | 'resources' }) {
  if (!items.length) return <span className="text-xs italic text-nb-gray-400">All</span>;
  return (
    <span onClick={stop}>
      <MultipleGroups groups={items} redirectGroupTab={tab} />
    </span>
  );
}

function DirectionPill({ bidirectional }: { bidirectional: boolean }) {
  return (
    <span
      title={bidirectional ? 'Bidirectional' : 'One-way'}
      className="inline-flex items-center justify-center min-w-[64px] h-7 px-3 rounded-md border border-nb-blue-400/40 bg-nb-blue-400/10 text-nb-blue-600 dark:text-nb-blue-400"
    >
      {bidirectional ? <ArrowLeftRight size={15} /> : <ArrowRight size={15} />}
    </span>
  );
}

function ProtocolBadges({ policy }: { policy: GroupPolicy }) {
  return (
    <span className="flex items-center gap-2 flex-wrap">
      <Badge variant="gray" className="uppercase gap-1.5"><Share2 size={11} />{policy.protocol || 'all'}</Badge>
      <Badge variant="gray" className="uppercase">{policy.ports.length ? policy.ports.join(', ') : 'all'}</Badge>
    </span>
  );
}

function PolicyName({ policy }: { policy: GroupPolicy }) {
  return (
    <span className="flex items-center gap-2.5 min-w-0">
      <CircleIcon active={policy.enabled} size={8} className="shrink-0" />
      <Text strong>{policy.name || '-'}</Text>
    </span>
  );
}

const policyColumns: ColumnDef<GroupPolicy>[] = [
  { id: 'name', accessorFn: (p) => p.name, header: header('Name'), sortingFn: 'text', cell: ({ row }) => <PolicyName policy={row.original} /> },
  { id: 'sources', accessorFn: (p) => p.sources.length, header: header('Sources'), cell: ({ row }) => <GroupList items={row.original.sources} tab="peers" /> },
  { id: 'direction', accessorFn: (p) => (p.bidirectional ? 1 : 0), header: header('Direction'), cell: ({ row }) => <DirectionPill bidirectional={row.original.bidirectional} /> },
  { id: 'destinations', accessorFn: (p) => p.destinations.length, header: header('Destinations'), cell: ({ row }) => <GroupList items={row.original.destinations} tab="resources" /> },
  { id: 'protocol', accessorFn: (p) => p.protocol, header: header('Proto & Ports'), cell: ({ row }) => <ProtocolBadges policy={row.original} /> },
];

export function GroupPoliciesSection({ group, canManage }: { group: GroupDetail; canManage: boolean }) {
  const all = usePolicies().data;
  const [editing, setEditing] = useState<Policy | null>(null);
  const [creating, setCreating] = useState(false);
  const addPolicy = canManage ? (
    <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
      <PlusCircle size={16} />
      Add Policy
    </Button>
  ) : undefined;
  const open = (row: GroupPolicy) => {
    const policy = all?.find((p) => (p.id || p.name) === row.id);
    if (policy) setEditing(policy);
  };
  return (
    <>
      <ReferenceTable
        text="Policies"
        columns={policyColumns}
        data={group.policies}
        initialSorting={[{ id: 'name', desc: false }]}
        searchPlaceholder="Search by name..."
        action={addPolicy}
        onRowClick={open}
        ignoredCells={['sources', 'destinations']}
        empty={
          <EmptyCard
            tab="policies"
            title="This group has no policies"
            description={canManage
              ? 'No access-control policy references this group yet. Use Add Policy to create one with this group as the source.'
              : 'No access-control policy references this group.'}
            action={addPolicy}
          />
        }
        card={(p) => (
          <>
            <div className="flex items-center justify-between gap-2 min-w-0"><PolicyName policy={p} /></div>
            <div className="flex items-center gap-2 flex-wrap" onClick={stop}>
              <GroupList items={p.sources} tab="peers" />
              <DirectionPill bidirectional={p.bidirectional} />
              <GroupList items={p.destinations} tab="resources" />
            </div>
            <ProtocolBadges policy={p} />
          </>
        )}
      />
      <AccessControlModal
        open={!!editing || creating}
        onOpenChange={(value) => {
          if (!value) {
            setEditing(null);
            setCreating(false);
          }
        }}
        policy={editing || undefined}
        initialSources={creating ? [group.id] : undefined}
      />
    </>
  );
}

function ResourceType({ type }: { type?: string }) {
  return <Badge variant="gray" className="gap-1.5 capitalize"><Layers3Icon size={11} />{(type || 'resource').replace(/_/g, ' ')}</Badge>;
}

const resourceColumns: ColumnDef<GroupResourceRef>[] = [
  { id: 'name', accessorFn: (r) => r.name || r.id, header: header('Name'), sortingFn: 'text', cell: ({ row }) => row.original.name ? <Text strong>{row.original.name}</Text> : <Mono>{row.original.id}</Mono> },
  { id: 'type', accessorFn: (r) => r.type || '', header: header('Type'), cell: ({ row }) => <ResourceType type={row.original.type} /> },
  { id: 'address', accessorFn: (r) => r.address || '', header: header('Address'), cell: ({ row }) => <Mono>{row.original.address || '-'}</Mono> },
  { id: 'network', accessorFn: (r) => r.network_name || '', header: header('Network'), cell: ({ row }) => <Text>{row.original.network_name || '-'}</Text> },
  { id: 'status', accessorFn: (r) => (r.enabled !== false ? 1 : 0), header: header('Status'), cell: ({ row }) => <StatusBadge enabled={row.original.enabled !== false} /> },
];

export function GroupResourcesSection({ group, canCreate }: { group: GroupDetail; canCreate: boolean }) {
  const navigate = useNavigate();
  const createResource = canCreate ? (
    <Button variant="primary" size="sm" onClick={() => navigate('/networks')}>
      <PlusCircle size={16} />
      Create Resource
      <ArrowUpRightIcon size={16} />
    </Button>
  ) : undefined;
  return (
    <ReferenceTable
      text="Resources"
      columns={resourceColumns}
      data={group.resources}
      initialSorting={[{ id: 'name', desc: false }]}
      searchPlaceholder="Search by name, address or network..."
      action={createResource}
      onRowClick={(r) => {
        if (r.network_id) navigate(`/networks/${encodeURIComponent(r.network_id)}?tab=resources&resource=${encodeURIComponent(r.id)}`);
      }}
      empty={
        <EmptyCard
          tab="resources"
          title="This group has no assigned resources"
          description="No network resources are assigned to this group. Resources are created inside a network - assign this group there."
          action={createResource}
        />
      }
      card={(r) => (
        <>
          <div className="flex items-start justify-between gap-2 min-w-0">
            {r.name ? <Text strong>{r.name}</Text> : <Mono>{r.id}</Mono>}
            <span className="shrink-0"><StatusBadge enabled={r.enabled !== false} /></span>
          </div>
          <div><ResourceType type={r.type} /></div>
          <Mono>{r.address || '-'}</Mono>
          {r.network_name && <Field label="Network">{r.network_name}</Field>}
        </>
      )}
    />
  );
}

const routeColumns: ColumnDef<GroupRoute>[] = [
  {
    id: 'network_id', accessorFn: (r) => r.network_id, header: header('Network ID'), sortingFn: 'text',
    cell: ({ row }) => (
      <span className="flex flex-col min-w-0">
        <Text strong>{row.original.network_id || '-'}</Text>
        {row.original.description && <span className="text-xs text-nb-gray-400 break-words">{row.original.description}</span>}
      </span>
    ),
  },
  { id: 'network', accessorFn: (r) => r.network || '', header: header('Network / Domains'), cell: ({ row }) => <Mono>{row.original.network || '-'}</Mono> },
  { id: 'metric', accessorFn: (r) => r.metric ?? -1, header: header('Metric'), cell: ({ row }) => <Mono>{row.original.metric ?? '-'}</Mono> },
  { id: 'masquerade', accessorFn: (r) => (r.masquerade ? 1 : 0), header: header('Masquerade'), cell: ({ row }) => row.original.masquerade ? <Badge variant="green">On</Badge> : <Badge variant="gray">Off</Badge> },
  { id: 'status', accessorFn: (r) => (r.enabled ? 1 : 0), header: header('Status'), cell: ({ row }) => <StatusBadge enabled={row.original.enabled} /> },
];

export function GroupRoutesSection({ group }: { group: GroupDetail }) {
  return (
    <ReferenceTable
      text="Network Routes"
      columns={routeColumns}
      data={group.routes}
      initialSorting={[{ id: 'network_id', desc: false }]}
      searchPlaceholder="Search by network ID or range..."
      empty={<EmptyCard tab="routes" title="This group has no network routes" description="No route references this group. Assign this group when creating a network route." />}
      card={(r) => (
        <>
          <div className="flex items-start justify-between gap-2 min-w-0">
            <span className="flex flex-col min-w-0">
              <Text strong>{r.network_id || '-'}</Text>
              {r.description && <span className="text-xs text-nb-gray-400 break-words">{r.description}</span>}
            </span>
            <span className="shrink-0"><StatusBadge enabled={r.enabled} /></span>
          </div>
          <Field label="Network / Domains"><Mono>{r.network || '-'}</Mono></Field>
          <Field label="Metric"><Mono>{r.metric ?? '-'}</Mono></Field>
          <Field label="Masquerade">{r.masquerade ? 'On' : 'Off'}</Field>
        </>
      )}
    />
  );
}

function NameserverName({ ns }: { ns: GroupNameserver }) {
  return (
    <span className="flex items-center gap-2 min-w-0 flex-wrap">
      <Text strong>{ns.name || '-'}</Text>
      {ns.primary && <Badge variant="blue">Primary</Badge>}
    </span>
  );
}

function Domains({ domains }: { domains: string[] }) {
  if (!domains.length) return <span className="text-xs italic text-nb-gray-400">All domains</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {domains.map((d) => <Badge key={d} variant="gray">{d}</Badge>)}
    </span>
  );
}

const nameserverColumns: ColumnDef<GroupNameserver>[] = [
  { id: 'name', accessorFn: (n) => n.name, header: header('Name'), sortingFn: 'text', cell: ({ row }) => <NameserverName ns={row.original} /> },
  { id: 'nameservers', accessorFn: (n) => n.nameservers.join(', '), enableSorting: false, header: header('Nameservers'), cell: ({ row }) => <Mono>{row.original.nameservers.join(', ') || '-'}</Mono> },
  { id: 'domains', accessorFn: (n) => n.domains.join(', '), enableSorting: false, header: header('Domains'), cell: ({ row }) => <Domains domains={row.original.domains} /> },
  { id: 'status', accessorFn: (n) => (n.enabled ? 1 : 0), header: header('Status'), cell: ({ row }) => <StatusBadge enabled={row.original.enabled} /> },
];

function ManageDnsButton({ to, label }: { to: string; label: string }) {
  const navigate = useNavigate();
  return (
    <Button variant="primary" size="sm" onClick={() => navigate(to)}>
      {label}
      <ArrowUpRightIcon size={16} />
    </Button>
  );
}

export function GroupNameserversSection({ group }: { group: GroupDetail }) {
  const manage = <ManageDnsButton to="/dns/nameservers" label="Manage Nameservers" />;
  return (
    <ReferenceTable
      text="Nameservers"
      columns={nameserverColumns}
      data={group.nameservers}
      initialSorting={[{ id: 'name', desc: false }]}
      searchPlaceholder="Search by name, nameserver or domain..."
      action={manage}
      empty={<EmptyCard tab="nameservers" title="This group has no nameservers" description="No nameserver group references this group. Assign this group as a distribution group on the Nameservers page." action={manage} />}
      card={(ns) => (
        <>
          <div className="flex items-start justify-between gap-2 min-w-0">
            <NameserverName ns={ns} />
            <span className="shrink-0"><StatusBadge enabled={ns.enabled} /></span>
          </div>
          <Mono>{ns.nameservers.join(', ') || '-'}</Mono>
          <Field label="Domains"><Domains domains={ns.domains} /></Field>
        </>
      )}
    />
  );
}

const zoneColumns: ColumnDef<GroupZone>[] = [
  { id: 'name', accessorFn: (z) => z.name, header: header('Name'), sortingFn: 'text', cell: ({ row }) => <Text strong>{row.original.name || '-'}</Text> },
  { id: 'domain', accessorFn: (z) => z.domain, header: header('Domain'), sortingFn: 'text', cell: ({ row }) => <Mono>{row.original.domain || '-'}</Mono> },
  { id: 'status', accessorFn: (z) => (z.enabled ? 1 : 0), header: header('Status'), cell: ({ row }) => <StatusBadge enabled={row.original.enabled} /> },
];

export function GroupZonesSection({ group }: { group: GroupDetail }) {
  const manage = <ManageDnsButton to="/dns/zones" label="Manage Zones" />;
  return (
    <ReferenceTable
      text="Zones"
      columns={zoneColumns}
      data={group.zones}
      initialSorting={[{ id: 'name', desc: false }]}
      searchPlaceholder="Search by name or domain..."
      action={manage}
      empty={<EmptyCard tab="zones" title="This group has no DNS zones" description="No DNS zone is distributed to this group. Assign this group as a distribution group on the Zones page." action={manage} />}
      card={(z) => (
        <>
          <div className="flex items-start justify-between gap-2 min-w-0">
            <Text strong>{z.name || '-'}</Text>
            <span className="shrink-0"><StatusBadge enabled={z.enabled} /></span>
          </div>
          <Mono>{z.domain || '-'}</Mono>
        </>
      )}
    />
  );
}

function setupKeyState(k: GroupSetupKey): { label: string; variant: 'green' | 'red' | 'gray' } {
  if (k.revoked) return { label: 'Revoked', variant: 'red' };
  if (!k.valid) return { label: k.state || 'Expired', variant: 'gray' };
  return { label: k.state || 'Valid', variant: 'green' };
}

function SetupKeyName({ k }: { k: GroupSetupKey }) {
  return (
    <span className="flex items-center gap-2 min-w-0 flex-wrap">
      <Text strong>{k.name || '-'}</Text>
      {k.ephemeral && <Badge variant="gray">Ephemeral</Badge>}
    </span>
  );
}

function SetupKeyState({ k }: { k: GroupSetupKey }) {
  const state = setupKeyState(k);
  return <Badge variant={state.variant} className="capitalize">{state.label}</Badge>;
}

function usage(k: GroupSetupKey) {
  return `${k.used_times}${k.usage_limit ? ` / ${k.usage_limit}` : ''}`;
}

const setupKeyColumns: ColumnDef<GroupSetupKey>[] = [
  { id: 'name', accessorFn: (k) => k.name, header: header('Name'), sortingFn: 'text', cell: ({ row }) => <SetupKeyName k={row.original} /> },
  { id: 'state', accessorFn: (k) => setupKeyState(k).label, header: header('State'), cell: ({ row }) => <SetupKeyState k={row.original} /> },
  { id: 'type', accessorFn: (k) => k.type || '', header: header('Type'), cell: ({ row }) => <Badge variant="gray" className="capitalize">{(row.original.type || 'reusable').replace(/_/g, ' ')}</Badge> },
  { id: 'usage', accessorFn: (k) => k.used_times, header: header('Usage'), cell: ({ row }) => <Mono>{usage(row.original)}</Mono> },
  { id: 'expires', accessorFn: (k) => k.expires || '', header: header('Expires'), cell: ({ row }) => <Text>{formatMaybeDate(row.original.expires || undefined)}</Text> },
];

export function GroupSetupKeysSection({ group, canCreate }: { group: GroupDetail; canCreate: boolean }) {
  const [adding, setAdding] = useState(false);
  const addSetupKey = canCreate ? (
    <Button variant="primary" size="sm" onClick={() => setAdding(true)}>
      <PlusCircle size={16} />
      Add Setup Key
    </Button>
  ) : undefined;
  return (
    <>
      <ReferenceTable
        text="Setup Keys"
        columns={setupKeyColumns}
        data={group.setupKeys}
        initialSorting={[{ id: 'name', desc: false }]}
        searchPlaceholder="Search by name..."
        action={addSetupKey}
        empty={<EmptyCard tab="setup-keys" title="This group has no setup keys" description="No setup key auto-assigns this group." action={addSetupKey} />}
        card={(k) => (
          <>
            <div className="flex items-start justify-between gap-2 min-w-0">
              <SetupKeyName k={k} />
              <span className="shrink-0"><SetupKeyState k={k} /></span>
            </div>
            <Field label="Type"><span className="capitalize">{(k.type || 'reusable').replace(/_/g, ' ')}</span></Field>
            <Field label="Usage"><Mono>{usage(k)}</Mono></Field>
            <Field label="Expires">{formatMaybeDate(k.expires || undefined)}</Field>
          </>
        )}
      />
      {adding && <SetupKeyCreateModal group={group} onClose={() => setAdding(false)} />}
    </>
  );
}
