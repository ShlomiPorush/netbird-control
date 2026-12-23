import { useMemo, type ReactNode } from 'react';
import { X } from 'lucide-react';
import ButtonGroup from '@nb/components/ButtonGroup';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { Label } from '@nb/components/Label';
import { SegmentedTabs } from '@nb/components/SegmentedTabs';
import { SelectDropdown } from '@nb/components/select/SelectDropdown';
import { cn } from '@nb/utils/helpers';
import { TargetSearch } from '@/components/access/TargetSearch';
import { TARGET_META } from '@/components/access/targets';
import { DURATION_PRESETS, DURATION_UNIT_OPTIONS, splitMinutes, UNIT_MIN, type DurationState, type DurationUnit } from '@/lib/duration';
import { formatMaybeDate } from '@/lib/logfmt';
import type { GrantTarget, NbUser } from '@/lib/types';

export function FormField({ label, help, children }: {
  label: ReactNode;
  help?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col min-w-0">
      <Label as="div">{label}</Label>
      {help && <HelpText>{help}</HelpText>}
      {children}
    </div>
  );
}

export function FieldWithHint({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <FormField label={label}>
      {children}
      {hint && <HelpText margin={false} className="mt-1.5">{hint}</HelpText>}
    </FormField>
  );
}

export function DurationField({ value, onChange }: { value: DurationState; onChange: (d: DurationState) => void }) {
  const set = (patch: Partial<DurationState>) => onChange({ ...value, ...patch });
  const split = splitMinutes(value.minutes);
  return (
    <SegmentedTabs value={value.mode} onChange={(mode) => set({ mode: mode === 'until' ? 'until' : 'in' })}>
      <SegmentedTabs.List>
        <SegmentedTabs.Trigger value="in">For a Duration</SegmentedTabs.Trigger>
        <SegmentedTabs.Trigger value="until">Until a Time</SegmentedTabs.Trigger>
      </SegmentedTabs.List>
      <SegmentedTabs.Content value="in">
        <div className="flex flex-col gap-3 pt-2">
          <ButtonGroup className="self-start flex-wrap">
            {DURATION_PRESETS.map((p) => (
              <ButtonGroup.Button
                key={p.m}
                variant={value.minutes === p.m ? 'tertiary' : 'secondary'}
                onClick={() => set({ minutes: p.m })}
              >
                {p.label}
              </ButtonGroup.Button>
            ))}
          </ButtonGroup>
          <div className="flex items-center gap-2">
            <div className="w-24">
              <Input
                type="number"
                min={1}
                aria-label="Duration"
                value={split.value}
                onChange={(e) => set({ minutes: (parseInt(e.target.value, 10) || 0) * UNIT_MIN[split.unit] })}
              />
            </div>
            <div className="w-36">
              <SelectDropdown
                value={split.unit}
                onChange={(v) => set({ minutes: split.value * UNIT_MIN[v as DurationUnit] })}
                options={DURATION_UNIT_OPTIONS}
              />
            </div>
          </div>
          <HelpText margin={false}>
            Expires around {formatMaybeDate(new Date(Date.now() + value.minutes * 60000).toISOString())}.
          </HelpText>
        </div>
      </SegmentedTabs.Content>
      <SegmentedTabs.Content value="until">
        <div className="pt-2">
          <Input type="datetime-local" aria-label="Until" value={value.until} onChange={(e) => set({ until: e.target.value })} />
        </div>
      </SegmentedTabs.Content>
    </SegmentedTabs>
  );
}

export interface UserChoice { id: string; name: string; email: string }

export function useUserChoices(users: NbUser[] | undefined): UserChoice[] {
  return useMemo(
    () => (users || [])
      .filter((u) => !u.is_service_user)
      .map((u) => ({ id: u.id, name: u.name || u.email || u.id, email: u.email || '' })),
    [users],
  );
}

export function UserPicker({ users, value, onChange }: { users: UserChoice[]; value: string; onChange: (id: string) => void }) {
  const options = useMemo(() => users.map((u) => ({
    value: u.id,
    label: u.name,
    searchValue: `${u.name} ${u.email}`,
    renderItem: () => (
      <span className="flex flex-col min-w-0 text-left">
        <span className="text-sm text-nb-gray-200 truncate">{u.name}</span>
        {u.email && u.email !== u.name && <span className="text-xs text-nb-gray-400 truncate">{u.email}</span>}
      </span>
    ),
  })), [users]);
  return (
    <SelectDropdown
      value={value}
      onChange={onChange}
      options={options}
      showSearch
      placeholder="Select a user..."
      searchPlaceholder="Search users..."
    />
  );
}

export function TargetSearchField({ chosen, onPick, placeholder, types, onEnterFree }: {
  chosen: GrantTarget[];
  onPick: (t: GrantTarget) => void;
  placeholder?: string;
  types?: string[];
  onEnterFree?: (text: string) => void;
}) {
  return <TargetSearch chosen={chosen} onPick={onPick} placeholder={placeholder} types={types} onEnterFree={onEnterFree} />;
}

export type ChipTone = 'default' | 'added' | 'blocked';

export function TargetChipList({ targets, onRemove, toneOf, showType = false }: {
  targets: GrantTarget[];
  onRemove: (index: number) => void;
  toneOf?: (t: GrantTarget) => ChipTone;
  showType?: boolean;
}) {
  if (!targets.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {targets.map((t, i) => {
        const tone = toneOf?.(t) ?? 'default';
        return (
          <span
            key={`${t.type}-${t.id}-${i}`}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border pl-2 pr-1 py-1 text-[0.78rem]',
              tone === 'added' && 'border-netbird/40 bg-netbird/10',
              tone === 'blocked' && 'border-red-500/30 bg-red-500/10',
              tone === 'default' && 'border-nb-gray-800 bg-nb-gray-920',
            )}
          >
            <span className={cn('inline-flex', tone === 'blocked' ? 'text-red-500' : 'text-nb-gray-400')}>{TARGET_META[t.type].icon}</span>
            <span className="text-nb-gray-200">{t.name || t.id}</span>
            {showType && <span className="text-nb-gray-400 text-[0.66rem] uppercase">{TARGET_META[t.type].label}</span>}
            {tone === 'added' && <span className="text-[0.65rem] uppercase tracking-wide text-netbird">Added</span>}
            <button
              type="button"
              aria-label={`Remove ${t.name || t.id}`}
              onClick={() => onRemove(i)}
              className="text-nb-gray-400 hover:text-red-500"
            >
              <X size={12} />
            </button>
          </span>
        );
      })}
    </div>
  );
}
