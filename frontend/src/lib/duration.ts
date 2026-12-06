export type DurationUnit = 'm' | 'h' | 'd';

export const UNIT_MIN: Record<DurationUnit, number> = { m: 1, h: 60, d: 1440 };

export const DURATION_PRESETS = [
  { label: '1h', m: 60 },
  { label: '8h', m: 480 },
  { label: '1 day', m: 1440 },
  { label: '1 week', m: 10080 },
];

export const DURATION_UNIT_OPTIONS: { value: DurationUnit; label: string }[] = [
  { value: 'm', label: 'Minutes' },
  { value: 'h', label: 'Hours' },
  { value: 'd', label: 'Days' },
];

export type DurationState = { mode: 'in' | 'until'; minutes: number; until: string };

export const DEFAULT_DURATION: DurationState = { mode: 'in', minutes: 480, until: '' };

export function durationFromMinutes(min: number): DurationState {
  return { mode: 'in', minutes: min && min >= 1 ? min : 480, until: '' };
}

export function durationPayload(d: DurationState, now: number = Date.now()): { durationMinutes?: number; expiresAt?: string } | null {
  if (d.mode === 'until') {
    if (!d.until) return null;
    const t = new Date(d.until);
    return (Number.isNaN(t.getTime()) || t.getTime() <= now) ? null : { expiresAt: t.toISOString() };
  }
  return d.minutes >= 1 ? { durationMinutes: Math.round(d.minutes) } : null;
}

export function splitMinutes(min: number): { value: number; unit: DurationUnit } {
  if (min && min % 1440 === 0) return { value: min / 1440, unit: 'd' };
  if (min && min % 60 === 0) return { value: min / 60, unit: 'h' };
  return { value: min || 0, unit: 'm' };
}
