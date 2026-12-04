import { useState } from 'react';
import { cn } from '@/lib/cn';
import { FieldHint, Input, SelectMenu } from '@/components/ui';
import { DURATION_PRESETS, DURATION_UNIT_OPTIONS, splitMinutes, UNIT_MIN, type DurationState, type DurationUnit } from '@/lib/duration';
import { formatMaybeDate } from '@/lib/logfmt';

const CHOICE = cn(
  'flex h-9 min-w-0 items-center justify-center rounded-lg px-1 text-[0.82rem] font-semibold whitespace-nowrap transition-colors',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-netbird-700 dark:focus-visible:outline-netbird-400',
);
const CHOICE_ON = 'bg-white text-nb-gray-900 shadow-[0_1px_3px_rgba(229,83,17,0.22)] ring-1 ring-netbird-600 dark:bg-nb-gray-800 dark:text-white dark:ring-netbird-400';
const CHOICE_OFF = 'text-nb-gray-600 hover:bg-white/60 hover:text-nb-gray-900 dark:text-nb-gray-400 dark:hover:bg-nb-gray-900';
const CHOICE_ROW = 'grid gap-1 rounded-xl bg-netbird-50 p-1 ring-1 ring-netbird-100 ring-inset dark:bg-nb-gray-920 dark:ring-nb-gray-900';

export function DurationChoices({ value, onChange }: { value: DurationState; onChange: (d: DurationState) => void }) {
  const isPreset = value.mode === 'in' && DURATION_PRESETS.some((p) => p.m === value.minutes);
  const [custom, setCustom] = useState(!isPreset);
  const set = (patch: Partial<DurationState>) => onChange({ ...value, ...patch });
  const split = splitMinutes(value.minutes);

  const choice = (key: string, label: string, on: boolean, pick: () => void) => (
    <button key={key} type="button" aria-pressed={on} onClick={pick} className={cn(CHOICE, on ? CHOICE_ON : CHOICE_OFF)}>
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className={cn(CHOICE_ROW, 'grid-cols-5')}>
        {DURATION_PRESETS.map((p) => choice(String(p.m), p.label, !custom && value.mode === 'in' && value.minutes === p.m, () => {
          setCustom(false);
          onChange({ ...value, mode: 'in', minutes: p.m });
        }))}
        {choice('custom', 'Custom', custom, () => setCustom(true))}
      </div>
      {custom && (
        <>
          <div className={cn(CHOICE_ROW, 'grid-cols-2')}>
            {choice('in', 'For a Duration', value.mode === 'in', () => set({ mode: 'in' }))}
            {choice('until', 'Until a Time', value.mode === 'until', () => set({ mode: 'until' }))}
          </div>
          {value.mode === 'in' ? (
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={1}
                aria-label="Duration"
                value={split.value}
                onChange={(e) => set({ minutes: (parseInt(e.target.value, 10) || 0) * UNIT_MIN[split.unit] })}
                className="w-24"
              />
              <div className="w-36">
                <SelectMenu
                  searchable={false}
                  value={split.unit}
                  onChange={(v) => set({ minutes: split.value * UNIT_MIN[v as DurationUnit] })}
                  options={DURATION_UNIT_OPTIONS}
                />
              </div>
            </div>
          ) : (
            <Input type="datetime-local" aria-label="Until" value={value.until} onChange={(e) => set({ until: e.target.value })} />
          )}
        </>
      )}
      {value.mode === 'in' && (
        <FieldHint>Expires around {formatMaybeDate(new Date(Date.now() + value.minutes * 60000).toISOString())}.</FieldHint>
      )}
    </div>
  );
}
