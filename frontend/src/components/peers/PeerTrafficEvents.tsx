import { useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { TrafficEventsView } from '@/components/logs/TrafficEventsView';
import { type Direction, DirectionToggle, TrafficEmptyCard } from '@/components/logs/TrafficToolbar';

function last7Days(): DateRange {
  const now = new Date();
  const from = new Date(now); from.setDate(from.getDate() - 7); from.setHours(0, 0, 0, 0);
  const to = new Date(now); to.setHours(23, 59, 59, 999);
  return { from, to };
}

export function PeerTrafficEvents({ query }: { query: string }) {
  const [direction, setDirection] = useState<Direction>('outbound');

  if (!query) {
    return <TrafficEmptyCard title="No Traffic Events" description="This peer has no address to match events against." />;
  }

  return (
    <div>
      <p className="p-default mb-1 text-[0.95rem] text-nb-gray-400">
        Here you can see all the {direction} traffic events for this peer.
      </p>
      <TrafficEventsView
        fixed={direction === 'outbound' ? { source: query } : { destination: query }}
        defaultRange={last7Days}
        rangeIsFilter={false}
        showTypeAndFilters={false}
        showRouter={false}
        seesAll={false}
        toolbarExtra={<DirectionToggle direction={direction} onChange={setDirection} />}
      />
    </div>
  );
}
