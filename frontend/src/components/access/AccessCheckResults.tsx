import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ColumnDef, FilterFn, SortingState, Table } from '@tanstack/react-table';
import { ChevronDown, ChevronRight, Monitor, Route, ShieldAlert, ShieldCheck, ShieldQuestion, ShieldX, TriangleAlert } from 'lucide-react';
import Button from '@nb/components/Button';
import { DataTable } from '@nb/components/table/DataTable';
import DataTableHeader from '@nb/components/table/DataTableHeader';
import { cn } from '@nb/utils/helpers';
import { SmallBadge } from '@/components/access/AccessCells';
import {
  authExplanation, authLabel, BLOCKER, deviceGap, PART_REASON, portsText, queryText, targetName, userExplanation, VERDICT,
  verdictLabel, verdictRank, whoSummary, whoUserMatches, type Tone,
} from '@/lib/accessCheck';
import { formatMaybeDate } from '@/lib/logfmt';
import type {
  AccessAnswer, AccessAuthGrant, AccessAuthResource, AccessCompactDevice, AccessConditional, AccessDevice, AccessGrantedBy, AccessNetworkAnswer,
  AccessPart, AccessQuery, AccessRouterStatus, AccessSummary, AccessTargetInfo, AccessVerdict, UserAccessResult, WhoAuthorizedUser,
  WhoHasAccessResult, WhoHasAccessUser,
} from '@/lib/types';

const TONE_VARIANT: Record<Tone, 'green' | 'yellow' | 'red' | 'gray'> = { green: 'green', amber: 'yellow', red: 'red', gray: 'gray' };

const PANEL = 'rounded-md border border-nb-gray-900 bg-nb-gray-940 min-w-0';
const NOTE = 'text-xs text-nb-gray-400';

function AuthBadge({ v, q, wrap }: { v: AccessVerdict; q?: AccessQuery; wrap?: boolean }) {
  return <SmallBadge variant={TONE_VARIANT[VERDICT[v].tone]} className={wrap ? 'whitespace-normal' : 'whitespace-nowrap'}>{authLabel(v, q)}</SmallBadge>;
}

function VerdictBadge({ v, q }: { v: AccessVerdict | 'cannot_connect'; q?: AccessQuery }) {
  return <SmallBadge variant={TONE_VARIANT[VERDICT[v].tone]} className="whitespace-nowrap">{verdictLabel(v, q)}</SmallBadge>;
}

function Dot({ on }: { on: boolean }) {
  return <span className={cn('inline-block h-2 w-2 rounded-full shrink-0', on ? 'bg-green-500' : 'bg-nb-gray-600')} />;
}

const isConditional = (a: AccessAnswer | AccessNetworkAnswer): a is AccessConditional => 'ifChecksPass' in a;
const isNetwork = (a: AccessAnswer | AccessNetworkAnswer): a is AccessNetworkAnswer => 'perResource' in a;

const BANNER: Record<Tone, string> = {
  green: 'border-green-500/40 bg-green-500/5',
  amber: 'border-netbird/40 bg-netbird/5',
  red: 'border-red-500/40 bg-red-500/5',
  gray: 'border-nb-gray-800 bg-nb-gray-930/60',
};

const BANNER_ICON: Record<Tone, ReactNode> = {
  green: <ShieldCheck size={26} className="text-green-500" />,
  amber: <ShieldAlert size={26} className="text-netbird" />,
  red: <ShieldX size={26} className="text-red-500" />,
  gray: <ShieldQuestion size={26} className="text-nb-gray-400" />,
};

function Banner({ tone, title, children }: { tone: Tone; title: string; children?: ReactNode }) {
  return (
    <div className={cn('rounded-md border p-5 flex gap-4 items-start min-w-0', BANNER[tone])} data-testid="access-check-verdict">
      <div className="shrink-0 mt-0.5">{BANNER_ICON[tone]}</div>
      <div className="min-w-0">
        <h2 className="text-lg md:text-xl font-semibold text-nb-gray-100 break-words">{title}</h2>
        {children && <div className="mt-1 text-sm text-nb-gray-300 space-y-1">{children}</div>}
      </div>
    </div>
  );
}

function Warnings({ target, routers, legacy }: { target: AccessTargetInfo; routers: AccessRouterStatus[]; legacy?: { resource: string; route: string }[] }) {
  const items: string[] = [];
  if (target.type === 'resource' && target.enabled === false) items.push('This resource is disabled. Only an enabled resource with an overlapping address can still route to it.');
  for (const r of routers) {
    if (r.status === 'offline') items.push(`No routing peer is online in network "${r.network.name}" - nothing routes through it right now.`);
    if (r.status === 'none') items.push(`Network "${r.network.name}" has no routing peer that can route (none set up, all disabled, or blocked by compliance checks) - nothing routes through it.`);
    if (r.status === 'unknown') items.push(`It is not known whether the routing peers of network "${r.network.name}" can route right now (they could not be read, or their compliance or sign-in state is uncertain).`);
  }
  for (const route of new Set((legacy || []).map((l) => l.route))) items.push(`The legacy network route "${route}" also covers this address. This check does not evaluate legacy routes.`);
  if (!items.length) return null;
  return (
    <div className="rounded-md border border-netbird/40 bg-netbird/5 p-4 flex flex-col gap-1.5">
      {items.map((t) => (
        <p key={t} className="flex gap-2 text-sm text-nb-gray-300"><TriangleAlert size={15} className="text-netbird shrink-0 mt-0.5" />{t}</p>
      ))}
    </div>
  );
}

function Collapsible({ title, badge, children }: { title: string; badge?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={PANEL}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-full flex flex-wrap items-center gap-x-3 gap-y-2 p-4 text-left">
        {open ? <ChevronDown size={16} className="text-nb-gray-400" /> : <ChevronRight size={16} className="text-nb-gray-400" />}
        <span className="text-base font-medium text-nb-gray-100">{title}</span>
        {badge && <span className="ml-auto">{badge}</span>}
      </button>
      {open && <div className="border-t border-nb-gray-900 p-4">{children}</div>}
    </div>
  );
}

function TempBadge({ g }: { g: Pick<AccessGrantedBy, 'temp'> }) {
  if (g.temp?.state === 'active') {
    return <SmallBadge variant="gray" className="whitespace-normal text-left">Temporary #{g.temp.id}{g.temp.expiresAt ? ` until ${formatMaybeDate(g.temp.expiresAt)}` : ''}</SmallBadge>;
  }
  if (g.temp?.state === 'ended') {
    return <SmallBadge variant="red" className="whitespace-normal text-left">Temporary #{g.temp.id} ended - still open in NetBird, cleanup not finished</SmallBadge>;
  }
  return null;
}

function GrantLine({ g }: { g: AccessGrantedBy | AccessAuthGrant }) {
  return (
    <p className="text-xs text-nb-gray-400 flex flex-wrap items-center gap-1.5">
      <span className="font-medium text-nb-gray-300">{g.policy}</span>
      <span>({portsText(g.ports)}) through {g.via.join(', ')}</span>
      {'infra' in g && g.infra && <SmallBadge variant="blue">Browser Gateway</SmallBadge>}
      {'postureChecks' in g && g.postureChecks && <SmallBadge variant="yellow" className="whitespace-normal text-left">Posture: {g.postureChecks.join(', ') || 'checks'}</SmallBadge>}
      <TempBadge g={g} />
    </p>
  );
}

export function UserResult({ r }: { r: UserAccessResult }) {
  const a = r.authorization;
  const gap = deviceGap(r);
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <Banner tone={VERDICT[a.verdict].tone} title={`${r.user.name}: ${authLabel(a.verdict, r.query)}`}>
        <p className="text-nb-gray-400">Target: {targetName(r.target)} · {queryText(r.query)}</p>
        <p>{authExplanation(a, r.query)}</p>
        {gap && <p className="flex gap-1.5 items-start"><TriangleAlert size={14} className="text-netbird shrink-0 mt-0.5" />{gap}</p>}
      </Banner>
      {a.resources.length > 0 && (
        <div className={cn(PANEL, 'p-4 flex flex-col gap-3')}>
          <h3 className="text-base font-medium text-nb-gray-100">Why</h3>
          {a.resources.map((x) => <AuthResourceRow key={x.resource.id} x={x} q={r.query} single={a.resources.length === 1} />)}
          <p className={NOTE}>
            <span className="font-medium">User&apos;s groups:</span> {a.groups.length ? a.groups.join(', ') : 'none'} (plus All) - their own groups and their devices&apos; groups.
          </p>
        </div>
      )}
      <Collapsible title="Device Details" badge={<VerdictBadge v={r.verdict} q={r.query} />}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-nb-gray-300">{userExplanation(r)}</p>
          <Warnings target={r.target} routers={r.routers} legacy={r.legacyRoutes} />
          {r.devices.map((d) => <DeviceCard key={d.id} d={d} q={r.query} defaultOpen={r.devices.length === 1} />)}
        </div>
      </Collapsible>
    </div>
  );
}

function AuthResourceRow({ x, q, single }: { x: AccessAuthResource; q: AccessQuery; single: boolean }) {
  return (
    <div className="rounded-md bg-nb-gray-930/60 px-3 py-2.5 text-sm flex flex-col gap-1.5">
      {!single && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-nb-gray-100">{x.resource.name}</span>
          <span className="text-xs text-nb-gray-400 break-all">{x.resource.address}</span>
          <span className="ml-auto"><AuthBadge v={x.verdict} q={q} /></span>
        </div>
      )}
      {x.grantedBy.length === 0 && !x.blockedBy.length && <p className={NOTE}>No policy from the user&apos;s groups reaches it.</p>}
      {x.grantedBy.map((g, i) => <GrantLine key={`${g.policyId}-${i}`} g={g} />)}
      {x.grantedBy.length > 0 && <p className="text-xs text-nb-gray-400"><span className="font-medium">Authorized:</span> {portsText(x.allowed)}</p>}
      {!!x.blockedBy.length && <p className="text-xs text-nb-gray-400"><span className="font-medium">Blocked by:</span> {x.blockedBy.join(', ')}</p>}
    </div>
  );
}

function DeviceCard({ d, q, defaultOpen }: { d: AccessDevice; q: AccessQuery; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-md border border-nb-gray-900 min-w-0">
      <div className="relative w-full flex flex-wrap items-center gap-x-3 gap-y-2 p-4 text-left">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} details for ${d.name}`}
          className="after:absolute after:inset-0"
        >
          {open ? <ChevronDown size={16} className="text-nb-gray-400" /> : <ChevronRight size={16} className="text-nb-gray-400" />}
        </button>
        <Monitor size={16} className="text-nb-gray-400" />
        <Link to={`/peers/${encodeURIComponent(d.id)}`} className="relative z-10 font-medium text-nb-gray-100 hover:underline break-all">{d.name}</Link>
        <span className="inline-flex items-center gap-1.5 text-xs text-nb-gray-400"><Dot on={d.connected} />{d.connected ? 'Online' : 'Offline'}</span>
        {d.infrastructure && <SmallBadge variant="blue">Infrastructure</SmallBadge>}
        <span className="ml-auto"><VerdictBadge v={d.effective} q={q} /></span>
      </div>
      {d.blockers.length > 0 && (
        <div className="px-4 pb-3 -mt-1 flex flex-col gap-1">
          {d.blockers.map((b) => <p key={b} className="flex gap-2 text-sm text-red-500"><TriangleAlert size={14} className="shrink-0 mt-0.5" />{BLOCKER[b]}</p>)}
        </div>
      )}
      {open && <div className="border-t border-nb-gray-900 p-4"><AnswerView a={d.answer} q={q} /></div>}
    </div>
  );
}

function AnswerView({ a, q }: { a: AccessAnswer | AccessNetworkAnswer; q: AccessQuery }) {
  if (isNetwork(a)) {
    if (!a.perResource.length) return <p className="text-sm text-nb-gray-400">This network has no resources.</p>;
    return <div className="flex flex-col gap-3">{a.perResource.map((r) => <NetworkResourceRow key={r.resource.id} r={r} q={q} />)}</div>;
  }
  if (isConditional(a)) {
    return (
      <div className="flex flex-col gap-4">
        <div className="text-sm text-nb-gray-300 flex flex-col gap-1">
          {a.posturePolicies.map((p) => (
            <p key={p.policy}><span className="font-medium">{p.policy}</span> requires: {p.checks.join(', ') || 'posture checks'}</p>
          ))}
          <p className={NOTE}>Below are the two extremes. A device that passes only some checks can get a different answer.</p>
        </div>
        <SummaryView title="If The Device Passes Every Check" s={a.ifChecksPass} q={q} />
        <SummaryView title="If The Device Fails Every Check" s={a.ifChecksFail} q={q} />
      </div>
    );
  }
  return <SummaryView s={a} q={q} />;
}

function NetworkResourceRow({ r, q }: { r: AccessNetworkAnswer['perResource'][number]; q: AccessQuery }) {
  const [open, setOpen] = useState(r.verdict !== 'denied');
  return (
    <div className="rounded-md border border-nb-gray-900">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-full flex flex-wrap items-center gap-2 px-3 py-2.5 text-left">
        {open ? <ChevronDown size={14} className="text-nb-gray-400" /> : <ChevronRight size={14} className="text-nb-gray-400" />}
        <span className="font-medium text-sm text-nb-gray-100">{r.resource.name}</span>
        <span className="text-xs text-nb-gray-400 break-all">{r.resource.address}</span>
        <span className="ml-auto"><VerdictBadge v={r.verdict} q={q} /></span>
      </button>
      {open && <div className="border-t border-nb-gray-900 p-3"><AnswerView a={r.answer} q={q} /></div>}
    </div>
  );
}

function SummaryView({ s, q, title }: { s: AccessSummary; q: AccessQuery; title?: string }) {
  return (
    <div className="flex flex-col gap-2">
      {title && (
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm font-medium text-nb-gray-200">{title}</h4>
          <VerdictBadge v={s.verdict} q={q} />
        </div>
      )}
      {s.overlapNotChecked && <p className={NOTE}>Overlap with other resources is not checked for this address type.</p>}
      {!!s.postureIndependent?.length && (
        <p className={NOTE}>
          The same answer whether or not the device passes {s.postureIndependent.map((x) => x.checks.join(', ')).filter(Boolean)[0] || 'its posture checks'} ({s.postureIndependent.map((x) => x.policy).join(', ')}).
        </p>
      )}
      <div className="flex flex-col gap-2">
        {s.parts.map((p) => <PartRow key={p.label} p={p} single={s.parts.length === 1} />)}
      </div>
    </div>
  );
}

const ANSWER_DOT: Record<AccessPart['answer'], string> = { yes: 'bg-green-500', no: 'bg-red-500', unknown: 'bg-nb-gray-500' };
const ANSWER_TEXT: Record<AccessPart['answer'], string> = { yes: 'Reachable', no: 'Not reachable', unknown: 'Cannot tell' };

function PartRow({ p, single }: { p: AccessPart; single: boolean }) {
  return (
    <div className="rounded-md bg-nb-gray-930/60 px-3 py-2.5 text-sm flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn('h-2 w-2 rounded-full shrink-0', ANSWER_DOT[p.answer])} />
        {!single && <span className="font-mono text-[0.8rem] text-nb-gray-100 break-all">{p.label}</span>}
        <span className="text-nb-gray-300">{ANSWER_TEXT[p.answer]}</span>
        {p.winner && (
          <span className="inline-flex items-center gap-1 text-xs text-nb-gray-400">
            <Route size={12} /> via {p.winner.name}{p.winner.network ? ` (${p.winner.network.name})` : ''}{p.overlapping ? ' - an overlapping resource' : ''}
          </span>
        )}
      </div>
      {p.reason && (
        <p className={NOTE}>
          {PART_REASON[p.reason]}{p.winners?.length ? `: ${p.winners.map((w) => `${w.name}${w.network ? ` (${w.network.name})` : ''}`).join(', ')}` : ''}
        </p>
      )}
      {p.allowed && <p className="text-xs text-nb-gray-400"><span className="font-medium">Open:</span> {portsText(p.allowed)}</p>}
      {!!p.grantedBy?.length && (
        <div className="flex flex-col gap-1">
          {p.grantedBy.map((g, i) => <GrantLine key={`${g.policyId}-${i}`} g={g} />)}
        </div>
      )}
      {!!p.blockedBy?.length && <p className="text-xs text-nb-gray-400"><span className="font-medium">Blocked by:</span> {p.blockedBy.join(', ')}</p>}
      {p.variesByRouter && <p className={NOTE}>Shown: only the ports open through every routing peer of this network. Some routing peers open more.</p>}
      {p.note === 'unparsable_accept' && <p className={NOTE}>A rule with a port format this check does not understand was skipped.</p>}
    </div>
  );
}

export function WhoResult({ r, onDetails }: { r: WhoHasAccessResult; onDetails: (userId: string) => void }) {
  const summary = whoSummary(r.authorized, r.query);
  const deviceCount = r.users.length + r.pending.length + r.devices.length;
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <Banner tone={summary.tone} title={summary.title}>
        <p className="text-nb-gray-400">Target: {targetName(r.target)} · {queryText(r.query)}</p>
        {summary.lines.map((line) => <p key={line}>{line}</p>)}
      </Banner>
      {r.authorized.length > 0
        ? <AuthorizedTable rows={r.authorized} q={r.query} network={r.target.type === 'network'} onDetails={onDetails} />
        : (
          <div className={cn(PANEL, 'px-5 py-8 text-center')}>
            <p className="text-sm font-medium text-nb-gray-100">Nobody Is Authorized</p>
            <p className="mt-1 text-sm text-nb-gray-400">No policy from any user&apos;s groups reaches this target.</p>
          </div>
        )}
      {deviceCount > 0 && (
        <Collapsible title="Device Details">
          <div className="flex flex-col gap-4">
            <p className="text-sm text-nb-gray-300">What devices can reach right now, by the device&apos;s own groups and the routes NetBird applies.</p>
            <Warnings target={r.target} routers={r.routers} legacy={r.legacyRoutes} />
            {r.users.length > 0 && <UsersList title="Users' Devices" rows={r.users} q={r.query} onDetails={onDetails} />}
            {r.pending.length > 0 && <UsersList title="Pending - No Device In The Right Group Yet" rows={r.pending} q={r.query} onDetails={onDetails} />}
            {r.devices.length > 0 && (
              <div className="rounded-md border border-nb-gray-900 overflow-hidden">
                <h3 className="px-4 pt-4 pb-2 text-base font-medium text-nb-gray-100">Other Devices</h3>
                <p className={cn(NOTE, 'px-4 pb-3')}>Devices with access that belong to no listed user, such as servers added with a setup key.</p>
                <div className="divide-y divide-nb-gray-900">
                  {r.devices.map((d) => (
                    <div key={d.id} className="px-4 py-3 flex flex-wrap items-center gap-2">
                      <DeviceChip d={d} q={r.query} />
                      <span className={NOTE}>{deviceVia(d)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Collapsible>
      )}
    </div>
  );
}

const whoSearch: FilterFn<WhoAuthorizedUser> = (row, _columnId, value) => whoUserMatches(row.original, String(value ?? ''));

function UserCell({ u }: { u: { name: string; email: string } }) {
  return (
    <div className="min-w-0 max-w-[220px]">
      <p className="text-sm font-medium text-nb-gray-100 break-words">{u.name}</p>
      {u.email && u.email !== u.name && <p className="text-xs text-nb-gray-400 break-all">{u.email}</p>}
    </div>
  );
}

function AuthorizedVia({ u, network }: { u: WhoAuthorizedUser; network: boolean }) {
  return (
    <div className="flex flex-col gap-1 min-w-0">
      {u.resources.map((x) => (
        <p key={x.resource.id} className="text-xs text-nb-gray-400 flex flex-wrap items-center gap-1.5">
          {network && <span className="font-medium text-nb-gray-300">{x.resource.name}:</span>}
          <span>{x.policies.join(', ')}{x.via.length ? ` through ${x.via.join(', ')}` : ''}</span>
          {x.temporary && <SmallBadge variant="gray">Temporary</SmallBadge>}
        </p>
      ))}
    </div>
  );
}

function authorizedColumns(q: AccessQuery, network: boolean, onDetails: (id: string) => void): ColumnDef<WhoAuthorizedUser>[] {
  return [
    {
      id: 'user',
      accessorFn: (u) => (u.user.name || u.user.email || '').toLowerCase(),
      sortingFn: 'text',
      header: ({ column }) => <DataTableHeader column={column}>User</DataTableHeader>,
      cell: ({ row }) => <UserCell u={row.original.user} />,
    },
    {
      id: 'result',
      accessorFn: (u) => verdictRank(u.verdict),
      sortingFn: 'basic',
      header: ({ column }) => <DataTableHeader column={column}>Result</DataTableHeader>,
      cell: ({ row }) => <div className="max-w-[180px]"><AuthBadge v={row.original.verdict} q={q} wrap /></div>,
    },
    {
      id: 'via',
      accessorFn: (u) => u.resources.flatMap((x) => x.policies).join(', ').toLowerCase(),
      enableSorting: false,
      header: () => <span>Authorized Through</span>,
      cell: ({ row }) => <div className="max-w-[360px] py-1"><AuthorizedVia u={row.original} network={network} /></div>,
    },
    {
      id: 'details',
      accessorKey: 'user',
      header: '',
      enableSorting: false,
      meta: { fit: true },
      cell: ({ row }) => (
        <div className="pr-4">
          <Button size="xs" variant="secondary" onClick={() => onDetails(row.original.user.id)} data-testid="who-details">Details</Button>
        </div>
      ),
    },
  ];
}

function AuthorizedTable({ rows, q, network, onDetails }: {
  rows: WhoAuthorizedUser[];
  q: AccessQuery;
  network: boolean;
  onDetails: (userId: string) => void;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const columns = useMemo(() => authorizedColumns(q, network, onDetails), [q, network, onDetails]);
  return (
    <div className={cn(PANEL, 'overflow-x-auto')} data-testid="who-authorized">
      <DataTable
        uniqueKey="access-check-authorized"
        text="Authorized Users"
        data={rows}
        columns={columns}
        inset={false}
        sorting={sorting}
        setSorting={setSorting}
        initialPageSize={25}
        keepFiltersInLocalStorage={false}
        keepStateInLocalStorage={false}
        showResetFilterButton={false}
        globalFilterFn={whoSearch}
        searchPlaceholder="Search user, resource or policy..."
        paginationPaddingClassName="px-4 py-6 flex-wrap gap-4"
        noResultsTitle="No Matching Users"
        noResultsDescription="Try a different search."
        mobileRows={(table) => <AuthorizedCards table={table} q={q} network={network} onDetails={onDetails} />}
      />
    </div>
  );
}

function AuthorizedCards({ table, q, network, onDetails }: {
  table: Table<WhoAuthorizedUser>;
  q: AccessQuery;
  network: boolean;
  onDetails: (userId: string) => void;
}) {
  return (
    <div className="p-4 flex flex-col gap-2.5">
      {table.getRowModel().rows.map(({ original: u }) => (
        <div key={u.user.id} className="min-w-0 rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3">
          <div className="flex flex-col items-start gap-1.5">
            <UserCell u={u.user} />
            <AuthBadge v={u.verdict} q={q} wrap />
          </div>
          <div className="mt-2"><AuthorizedVia u={u} network={network} /></div>
          <div className="mt-3 flex justify-end">
            <Button size="xs" variant="secondary" onClick={() => onDetails(u.user.id)}>Details</Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function deviceVia(d: AccessCompactDevice): string {
  if (d.resources?.length) return d.resources.map((x) => `${x.resource.name}: ${verdictLabel(x.verdict)}`).join(' · ');
  return d.policies?.length ? `via ${d.policies.join(', ')}` : '';
}

function DeviceChip({ d, q }: { d: AccessCompactDevice; q: AccessQuery }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Dot on={d.connected} />
      <Link to={`/peers/${encodeURIComponent(d.id)}`} className="text-sm text-nb-gray-100 hover:underline break-all">{d.name}</Link>
      {d.infrastructure && <SmallBadge variant="blue">Infrastructure</SmallBadge>}
      {d.endedGrant && <SmallBadge variant="red">Ended Grant Still Open</SmallBadge>}
      {d.effective !== 'granted' && <VerdictBadge v={d.effective} q={q} />}
      {d.blockers.map((b) => <span key={b} className="text-xs text-red-500">{BLOCKER[b]}</span>)}
    </span>
  );
}

function UsersList({ title, rows, q, onDetails }: { title: string; rows: WhoHasAccessUser[]; q: AccessQuery; onDetails: (userId: string) => void }) {
  return (
    <div className="rounded-md border border-nb-gray-900 overflow-hidden">
      <h3 className="px-4 pt-4 pb-3 text-base font-medium text-nb-gray-100">{title}</h3>
      <div className="divide-y divide-nb-gray-900">
        {rows.map((u) => (
          <div key={u.user.id} className="px-4 py-3 flex flex-col gap-2 md:flex-row md:items-start md:gap-4">
            <div className="md:w-48 shrink-0 min-w-0"><UserCell u={u.user} /></div>
            <div className="shrink-0"><VerdictBadge v={u.verdict} q={q} /></div>
            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
              {u.devices.length
                ? u.devices.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center gap-2">
                    <DeviceChip d={d} q={q} />
                    <span className={NOTE}>{deviceVia(d)}</span>
                  </div>
                ))
                : <span className={NOTE}>{u.verdict === 'pending' ? 'No device in the right group yet' : 'No devices'}</span>}
            </div>
            <Button size="xs" variant="secondary" className="self-start" onClick={() => onDetails(u.user.id)}>Details</Button>
          </div>
        ))}
      </div>
    </div>
  );
}
