import ButtonGroup from '@nb/components/ButtonGroup';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { DURATION_PRESETS, DURATION_UNIT_OPTIONS, splitMinutes, UNIT_MIN, type DurationState, type DurationUnit } from '@/lib/duration';
import { formatMaybeDate } from '@/lib/logfmt';

const MODES: { mode: DurationState['mode']; label: string }[] = [
  { mode: 'in', label: 'For a Duration' },
  { mode: 'until', label: 'Until a Time' },
];

export function NbDurationControl({ value, onChange }: { value: DurationState; onChange: (d: DurationState) => void }) {
  const set = (patch: Partial<DurationState>) => onChange({ ...value, ...patch });
  const split = splitMinutes(value.minutes);
  return (
    <div className="flex flex-col gap-3">
      <ButtonGroup className="self-start max-w-full">
        {MODES.map(({ mode, label }, i) => (
          <ButtonGroup.Button
            key={mode}
            type="button"
            className={i > 0 ? '!border-l-0' : undefined}
            variant={value.mode === mode ? 'tertiary' : 'secondary'}
            onClick={() => set({ mode })}
          >
            {label}
          </ButtonGroup.Button>
        ))}
      </ButtonGroup>
      {value.mode === 'in' ? (
        <>
          <ButtonGroup className="self-start max-w-full">
            {DURATION_PRESETS.map((p, i) => (
              <ButtonGroup.Button
                key={p.m}
                type="button"
                className={i > 0 ? '!border-l-0' : undefined}
                variant={value.minutes === p.m ? 'tertiary' : 'secondary'}
                onClick={() => set({ minutes: p.m })}
              >
                {p.label}
              </ButtonGroup.Button>
            ))}
          </ButtonGroup>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={1}
              aria-label="Duration"
              maxWidthClass="w-24"
              value={split.value}
              onChange={(e) => set({ minutes: (parseInt(e.target.value, 10) || 0) * UNIT_MIN[split.unit] })}
            />
            <div className="w-36">
              <SelectDropdown
                value={split.unit}
                onChange={(v) => set({ minutes: split.value * UNIT_MIN[v as DurationUnit] })}
                options={DURATION_UNIT_OPTIONS}
                popoverWidth={144}
              />
            </div>
          </div>
          <HelpText margin={false}>
            Expires around {formatMaybeDate(new Date(Date.now() + value.minutes * 60000).toISOString())}.
          </HelpText>
        </>
      ) : (
        <Input type="datetime-local" aria-label="Until" value={value.until} onChange={(e) => set({ until: e.target.value })} />
      )}
    </div>
  );
}
