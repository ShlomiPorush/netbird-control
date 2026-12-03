import { ChevronRight, Code2 } from 'lucide-react';
import { cn } from '@nb/utils/helpers';
import { TrafficEventsBytesCell } from '@nb/cloud/traffic-events/table/TrafficEventsBytesCell';
import { TrafficEventsMachineCell } from '@nb/cloud/traffic-events/table/TrafficEventsMachineCell';
import { TrafficEventsPortCell } from '@nb/cloud/traffic-events/table/TrafficEventsPortCell';
import { TrafficEventsReporterCell } from '@nb/cloud/traffic-events/table/TrafficEventsReporterCell';
import { TrafficEventsTextCell } from '@nb/cloud/traffic-events/table/TrafficEventsTextCell';
import { routerOf, type TrafficFlow, type TrafficRow } from '@/lib/trafficEvents';
import type { LogEvent } from '@/lib/types';

export function TrafficRawButton({ row, onViewRaw }: { row: LogEvent; onViewRaw: (row: LogEvent) => void }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onViewRaw(row); }}
      title="View raw"
      aria-label="View raw"
      data-testid="traffic-raw"
      className="text-nb-gray-400 hover:text-netbird shrink-0"
    >
      <Code2 size={15} />
    </button>
  );
}

function CardSide({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-2 py-2">
      <div className="mb-1 px-2 text-[0.6rem] font-medium uppercase tracking-wide text-nb-gray-400">{label}</div>
      {children}
    </div>
  );
}

function CardBody({ row, showRouter }: { row: TrafficRow; showRouter: boolean }) {
  return (
    <>
      <div className="mt-2 rounded-md border border-nb-gray-900 divide-y divide-nb-gray-900">
        <CardSide label="Source"><TrafficEventsMachineCell event={row} isSource={true} /></CardSide>
        <CardSide label="Destination"><TrafficEventsMachineCell event={row} isSource={false} /></CardSide>
      </div>
      <div className="mt-2.5 flex items-start justify-between gap-3 flex-wrap">
        <TrafficEventsPortCell event={row} />
        <TrafficEventsBytesCell event={row} />
      </div>
      {showRouter && routerOf(row) && (
        <div className="mt-2 flex items-center gap-1">
          <span className="text-[0.6rem] font-medium uppercase tracking-wide text-nb-gray-400">Router</span>
          <TrafficEventsReporterCell event={row} />
        </div>
      )}
    </>
  );
}

function EventCard({ row, onViewRaw, showRouter, sub }: { row: TrafficRow; onViewRaw: (r: LogEvent) => void; showRouter: boolean; sub?: boolean }) {
  return (
    <div className={cn(sub ? 'p-3' : 'rounded-lg border border-nb-gray-900 bg-nb-gray-940 p-3')} data-traffic-card={sub ? 'event' : 'flow'}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 -ml-2"><TrafficEventsTextCell event={row} isSubRow={false} /></div>
        <TrafficRawButton row={row.rows[0]} onViewRaw={onViewRaw} />
      </div>
      <CardBody row={row} showRouter={showRouter} />
    </div>
  );
}

export function TrafficEventCards({ flows, expanded, onToggle, onViewRaw, showRouter, nested = false }: {
  flows: TrafficFlow[];
  expanded: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onViewRaw: (r: LogEvent) => void;
  showRouter: boolean;
  nested?: boolean;
}) {
  return (
    <div className={cn('flex flex-col gap-2.5', !nested && 'p-default')}>
      {flows.map((flow) => {
        if (!flow.subRows.length) return <EventCard key={flow.id} row={flow} onViewRaw={onViewRaw} showRouter={showRouter} />;
        const open = expanded.has(flow.id);
        return (
          <div key={flow.id} className="rounded-lg border border-nb-gray-900 bg-nb-gray-940" data-traffic-card="flow">
            <div
              role="button"
              tabIndex={0}
              aria-expanded={open}
              onClick={() => onToggle(flow.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(flow.id); } }}
              className="p-3 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-1">
                  <ChevronRight size={15} className={cn('mt-2 shrink-0 text-nb-gray-400 transition-transform', open && 'rotate-90')} />
                  <div className="min-w-0 -ml-1"><TrafficEventsTextCell event={flow} /></div>
                </div>
                <TrafficRawButton row={flow.rows[0]} onViewRaw={onViewRaw} />
              </div>
              <CardBody row={flow} showRouter={showRouter} />
            </div>
            {open && (
              <div className="border-t border-nb-gray-900 divide-y divide-nb-gray-900 bg-nb-gray-950/40">
                {flow.subRows.map((sub) => <EventCard key={sub.id} row={sub} onViewRaw={onViewRaw} showRouter={showRouter} sub />)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
