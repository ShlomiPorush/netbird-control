import { useCallback, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import Button from '@nb/components/Button';
import ButtonGroup from '@nb/components/ButtonGroup';
import { Callout } from '@nb/components/Callout';
import SquareIcon from '@nb/components/SquareIcon';
import GetStartedTest from '@nb/components/ui/GetStartedTest';
import { formatRadioChip, type RadioOption, RadioPicker } from '@nb/components/table/filters/RadioPicker';
import { TextInputPicker } from '@nb/components/table/filters/TextInputPicker';
import { formatUsersChip, type UserOption, UsersPicker } from '@nb/components/table/filters/UsersPicker';
import type { TableFilterDef } from '@nb/components/table/TableFilters';
import TrafficEventsIcon from '@nb/assets/icons/TrafficEventsIcon';
import type { LogParams } from '@/lib/queries';
import {
  errorStatus,
  loadErrorText,
  PROTOCOL_OPTIONS,
  readTrafficView,
  TRAFFIC_FILTER,
  TRAFFIC_VIEW_KEY,
  type TrafficPair,
  type TrafficType,
  type TrafficView,
} from '@/lib/trafficEvents';

function storedView(): TrafficView {
  try {
    return readTrafficView(localStorage.getItem(TRAFFIC_VIEW_KEY));
  } catch {
    return 'summary';
  }
}

export function useTrafficView(detailedParams: LogParams) {
  const qc = useQueryClient();
  const [view, setView] = useState<TrafficView>(storedView);
  const paramsRef = useRef(detailedParams);
  paramsRef.current = detailedParams;
  const changeView = useCallback((next: TrafficView) => {
    if (next !== 'detailed') qc.cancelQueries({ queryKey: ['logs', paramsRef.current], exact: true });
    setView(next);
    try {
      localStorage.setItem(TRAFFIC_VIEW_KEY, next);
    } catch {
      return;
    }
  }, [qc]);
  return [view, changeView] as const;
}

function Toggle<T extends string>({ value, options, onChange, testId }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  testId: string;
}) {
  return (
    <ButtonGroup>
      {options.map((o) => (
        <ButtonGroup.Button
          key={o.value}
          variant={value === o.value ? 'tertiary' : 'secondary'}
          onClick={() => onChange(o.value)}
          data-testid={`${testId}-${o.value.toLowerCase()}`}
          aria-pressed={value === o.value}
        >
          {o.label}
        </ButtonGroup.Button>
      ))}
    </ButtonGroup>
  );
}

export function TrafficViewToggle({ view, onChange }: { view: TrafficView; onChange: (v: TrafficView) => void }) {
  return (
    <Toggle
      value={view}
      onChange={onChange}
      testId="traffic-view"
      options={[{ value: 'summary', label: 'Summary' }, { value: 'detailed', label: 'Detailed' }]}
    />
  );
}

export function TrafficTypeToggle({ type, onChange }: { type: TrafficType; onChange: (v: TrafficType) => void }) {
  return (
    <Toggle
      value={type}
      onChange={onChange}
      testId="traffic-type"
      options={(['All', 'P2P', 'Routed', 'Proxy'] as const).map((v) => ({ value: v, label: v }))}
    />
  );
}

export type Direction = 'inbound' | 'outbound';

export function DirectionToggle({ direction, onChange }: { direction: Direction; onChange: (v: Direction) => void }) {
  return (
    <Toggle
      value={direction}
      onChange={onChange}
      testId="traffic-direction"
      options={[{ value: 'inbound', label: 'Inbound' }, { value: 'outbound', label: 'Outbound' }]}
    />
  );
}

const PROTOCOL_RADIO: RadioOption<string | undefined>[] = [
  { value: undefined, label: 'All' },
  ...PROTOCOL_OPTIONS,
];

function PairNote() {
  return <div className="max-w-[260px] px-3 py-2 text-xs text-nb-gray-400">Only traffic between this source and destination. Remove the filter to see all traffic.</div>;
}

const pairDef: TableFilterDef = {
  id: TRAFFIC_FILTER.pair,
  label: 'Pair',
  renderPicker: () => <PairNote />,
  formatChip: (v) => (v ? `Pair: ${(v as TrafficPair).label}` : null),
};

export function useTrafficFilterDefs(users: UserOption[], seesAll: boolean, withMenu = true) {
  return useMemo(() => {
    const menu: TableFilterDef[] = withMenu ? [
      ...(seesAll ? [{
        id: TRAFFIC_FILTER.user,
        label: 'User',
        renderPicker: (p) => <UsersPicker value={p.value as string | undefined} onChange={p.onChange} close={p.close} options={users} valueKey="id" />,
        formatChip: (v) => formatUsersChip(v as string | undefined, users, 'id'),
      } satisfies TableFilterDef] : []),
      {
        id: TRAFFIC_FILTER.protocol,
        label: 'Protocol',
        renderPicker: (p) => <RadioPicker value={p.value as string | undefined} onChange={p.onChange} close={p.close} options={PROTOCOL_RADIO} />,
        formatChip: (v) => formatRadioChip(v as string | undefined, PROTOCOL_RADIO),
      },
      {
        id: TRAFFIC_FILTER.source,
        label: 'Source',
        renderPicker: (p) => <TextInputPicker value={p.value as string | undefined} onChange={p.onChange} close={p.close} placeholder="Source IP / peer..." />,
        formatChip: (v) => (typeof v === 'string' && v ? `Source: ${v}` : null),
      },
      {
        id: TRAFFIC_FILTER.destination,
        label: 'Destination',
        renderPicker: (p) => <TextInputPicker value={p.value as string | undefined} onChange={p.onChange} close={p.close} placeholder="Destination IP / peer..." />,
        formatChip: (v) => (typeof v === 'string' && v ? `Destination: ${v}` : null),
      },
    ] : [];
    return { menu, chips: [...menu, pairDef] };
  }, [users, seesAll, withMenu]);
}

export function TrafficLoadError({ error, onRetry, retrying }: { error: unknown; onRetry: () => void; retrying: boolean }) {
  return (
    <div className="p-default pt-4" data-testid="traffic-error" data-status={errorStatus(error) ?? ''}>
      <Callout variant="error" icon={<AlertCircle size={14} className="shrink-0 relative top-[3px]" />}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span>{loadErrorText(error)}</span>
          <Button variant="secondary" size="xs" onClick={onRetry} disabled={retrying} data-testid="traffic-retry">
            {retrying ? 'Retrying…' : 'Retry'}
          </Button>
        </div>
      </Callout>
    </div>
  );
}

export function TrafficEmptyCard({ title, description }: { title: string; description: string }) {
  return (
    <GetStartedTest
      icon={<SquareIcon icon={<TrafficEventsIcon className="text-nb-gray-200" size={20} />} color="gray" size="large" />}
      title={title}
      description={description}
    />
  );
}
