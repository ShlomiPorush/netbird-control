import type { PortValue, PortPlan } from './types';
import type { BadgeVariant } from './automationView';

export type PortAction = 'openPorts' | 'openAddress' | 'close' | 'remove' | 'fix' | 'update' | 'rename' | 'alreadyOpen' | 'unchanged';

export interface PortReviewRow {
  action: PortAction;
  title: string;
  address: string;
  place: string;
  ports: PortValue[];
  servers: { id: string; name: string; port: PortValue }[];
  count: number;
  note: string;
}

export const PORT_ACTIONS: { key: PortAction; label: string; variant: BadgeVariant }[] = [
  { key: 'openPorts', label: 'Open Ports', variant: 'green' },
  { key: 'openAddress', label: 'Open Address', variant: 'green' },
  { key: 'close', label: 'Close', variant: 'red' },
  { key: 'remove', label: 'Delete Resource', variant: 'red' },
  { key: 'fix', label: 'Needs Fixing', variant: 'yellow' },
  { key: 'update', label: 'Update Policy', variant: 'blue' },
  { key: 'rename', label: 'Rename Resource', variant: 'blue' },
  { key: 'alreadyOpen', label: 'Already Open', variant: 'gray' },
  { key: 'unchanged', label: 'No Change', variant: 'gray' },
];

const CHANGES: PortAction[] = ['openPorts', 'openAddress', 'close', 'remove', 'update', 'rename'];

export function portReviewRows(plan: PortPlan): PortReviewRow[] {
  const rows: PortReviewRow[] = plan.entries.flatMap((entry) => {
    const row = (action: PortAction, ports: PortValue[], note = ''): PortReviewRow => ({
      action, ports, note, count: action === 'update' || action === 'rename' ? 1 : ports.length,
      title: entry.resource?.name || entry.create?.name || entry.address,
      address: entry.address,
      place: entry.create ? `New resource in ${entry.networkName}` : entry.networkName,
      servers: entry.servers.filter((s) => ports.includes(s.port)),
    });
    const rename = entry.rename ? [row('rename', [], `New name: ${entry.rename}`)] : [];
    if (entry.state === 'alreadyOpen') return [row('alreadyOpen', entry.ports), ...rename];
    if (entry.state === 'unchanged') return rename.length ? rename : [row('unchanged', entry.ports)];
    const changes = [
      ...rename,
      ...(entry.open.length ? [row(entry.open.includes('all') ? 'openAddress' : 'openPorts', entry.open)] : []),
      ...(entry.close.length ? [row('close', entry.close, entry.note)] : []),
    ];
    if (changes.length === rename.length && entry.state === 'change') {
      return [...rename, row('update', entry.ports, entry.ports.length ? 'The policy is set back to match the list and the Access Profile.' : 'The policy no longer exists in NetBird.')];
    }
    return changes;
  });
  const plain = { ports: [], servers: [], count: 1, place: '' };
  rows.push(
    ...plan.removeResources.filter((r) => !r.gone).map((r): PortReviewRow => ({
      ...plain, action: 'remove', title: r.name || r.address, address: r.address, note: 'This integration created it. It is deleted unless something else still uses it.',
    })),
    ...plan.issues.map((i): PortReviewRow => ({
      ...plain, action: 'fix', title: [i.name, i.id && `(${i.id})`].filter(Boolean).join(' ') || i.value, address: i.value, note: i.reason,
    })),
  );
  return PORT_ACTIONS.flatMap(({ key }) => rows.filter((r) => r.action === key));
}

export function portActionCounts(rows: PortReviewRow[]): Partial<Record<PortAction, number>> {
  const counts: Partial<Record<PortAction, number>> = {};
  for (const r of rows) counts[r.action] = (counts[r.action] || 0) + r.count;
  return counts;
}

export function hasPortChanges(rows: PortReviewRow[]): boolean {
  return rows.some((r) => CHANGES.includes(r.action));
}

export function filterPortRows(rows: PortReviewRow[], action: PortAction | null, q: string): PortReviewRow[] {
  const query = q.toLowerCase().trim();
  return rows.filter((r) => (!action || r.action === action)
    && (!query || [r.title, r.address, r.place, r.note, ...r.ports, ...r.servers.flatMap((s) => [s.id, s.name])]
      .some((v) => String(v).toLowerCase().includes(query))));
}

export function portsText(ports: PortValue[]): string {
  const parts: string[] = [];
  const numbers = ports.filter((p): p is number => p !== 'all').sort((a, b) => a - b);
  for (let i = 0; i < numbers.length; i++) {
    const start = numbers[i];
    while (numbers[i + 1] === numbers[i] + 1) i++;
    parts.push(numbers[i] === start ? String(start) : `${start}-${numbers[i]}`);
  }
  return parts.join(', ');
}

export function portCountText(ports: PortValue[]): string {
  if (ports.includes('all')) return 'Every Port';
  if (!ports.length) return '';
  return `${ports.length} ${ports.length === 1 ? 'Port' : 'Ports'}`;
}

export function portReviewCsv(rows: PortReviewRow[]): string {
  const esc = (v: unknown) => {
    const text = String(v ?? '');
    return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
  };
  const label = new Map(PORT_ACTIONS.map((a) => [a.key, a.label]));
  const lines = ['Action,Name,Address,Port,Network,Server ID,Server,Note'];
  for (const r of rows) {
    const items = r.servers.length ? r.servers : (r.ports.length ? r.ports : ['' as const]).map((port) => ({ id: '', name: '', port }));
    for (const s of items) lines.push([label.get(r.action), r.title, r.address, s.port, r.place, s.id, s.name, r.note].map(esc).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}
