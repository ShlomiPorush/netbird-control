import { useState } from 'react';
import { ActivityIcon } from 'lucide-react';
import { chartTicks } from '@/lib/home';
import { formatTimestamp } from '@/lib/logfmt';
import type { HourlyStat } from '@/lib/queries';

const hourLabel = (iso: string) => `${String(new Date(iso).getHours()).padStart(2, '0')}:00`;

export function HourlyChart({ data }: { data: HourlyStat[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = data.reduce((sum, d) => sum + d.count, 0);

  if (!data.length || total === 0) {
    return (
      <div className="h-56 flex flex-col items-center justify-center gap-2 text-xs text-nb-gray-400" data-testid="home-chart-empty">
        <ActivityIcon size={20} />
        <span>No traffic events in the last 24 hours</span>
      </div>
    );
  }

  const ticks = chartTicks(Math.max(...data.map((d) => d.count)));
  const top = ticks[ticks.length - 1];

  return (
    <div data-testid="home-chart">
      <div className="flex gap-2">
        <div className="relative h-56 w-10 shrink-0 text-[0.7rem] text-nb-gray-400 tabular-nums">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - (t / top) * 100}%` }}>
              {t.toLocaleString()}
            </span>
          ))}
        </div>
        <div className="relative h-56 flex-1 min-w-0">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-nb-gray-900" style={{ top: `${100 - (t / top) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[3px]">
            {data.map((d, i) => (
              <div
                key={d.hour}
                className="relative flex-1 h-full flex items-end"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                <div
                  className="w-full rounded-t-[2px] bg-netbird transition-opacity"
                  style={{
                    height: d.count ? `${Math.max((d.count / top) * 100, 1.5)}%` : '0%',
                    opacity: hover === null || hover === i ? 0.75 : 0.35,
                  }}
                />
              </div>
            ))}
          </div>
          {hover !== null && (
            <div
              className="absolute top-0 -translate-x-1/2 -translate-y-[calc(100%+6px)] z-10 whitespace-nowrap rounded-md border border-nb-gray-900 bg-nb-gray-940 shadow-lg px-3 py-2 text-xs pointer-events-none"
              style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
            >
              <div className="text-nb-gray-400">{formatTimestamp(data[hover].hour)}</div>
              <div className="mt-0.5 text-nb-gray-100">
                <span className="font-medium tabular-nums">{data[hover].count.toLocaleString()}</span> events
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="mt-2 ml-12 flex text-[0.7rem] text-nb-gray-400">
        {data.map((d, i) => (
          <span key={d.hour} className="flex-1 text-center">{i % 6 === 0 ? hourLabel(d.hour) : ''}</span>
        ))}
      </div>
    </div>
  );
}

export function chartTotalLine(data: HourlyStat[]): string {
  const total = data.reduce((sum, d) => sum + d.count, 0);
  const peak = Math.max(0, ...data.map((d) => d.count));
  return `${total.toLocaleString()} events, peak ${peak.toLocaleString()} per hour.`;
}
