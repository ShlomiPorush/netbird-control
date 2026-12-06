export const TRAFFIC_LAST_24H_PATH = '/events/traffic?range=24h';

const HOUR_MS = 3600_000;

export function last24HoursRange(now: Date = new Date()): { from: Date; to: undefined } {
  const hourStart = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS;
  return { from: new Date(hourStart - 23 * HOUR_MS), to: undefined };
}

export function isLast24HoursRange(range: { from?: Date; to?: Date } | undefined, now: Date = new Date()): boolean {
  if (!range?.from || range.to) return false;
  return range.from.getTime() === last24HoursRange(now).from.getTime();
}

export function niceCeiling(value: number): number {
  if (value <= 1) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((m) => m * magnitude >= value) ?? 10;
  return step * magnitude;
}

export function chartTicks(max: number): number[] {
  const top = niceCeiling(max);
  return top % 2 === 0 ? [0, top / 2, top] : [0, top];
}

export function expiresWithinDay(expiresAt: string, now: number = Date.now()): boolean {
  const left = new Date(expiresAt).getTime() - now;
  return left > 0 && left < 24 * HOUR_MS;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
