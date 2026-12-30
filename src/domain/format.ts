import { isoToMs } from '../../shared/clock.ts';

const relative = new Intl.RelativeTimeFormat('es', { numeric: 'auto', style: 'short' });

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

// Age of data as a Spanish label ("hace 2 h"), floored. The seconds band ends exactly where the
// minutes band starts, so no non-negative age reads "hace 0 min". Pure: the caller passes the clock.
export function formatAge(fromIso: string, nowMs: number): string {
  const elapsed = nowMs - isoToMs(fromIso);
  // Also catches NaN (unparseable date) and a timestamp in the future.
  if (!(elapsed >= MINUTE_MS)) return 'hace unos segundos';
  if (elapsed < HOUR_MS) return relative.format(-Math.floor(elapsed / MINUTE_MS), 'minute');
  if (elapsed < DAY_MS) return relative.format(-Math.floor(elapsed / HOUR_MS), 'hour');
  return relative.format(-Math.floor(elapsed / DAY_MS), 'day');
}
