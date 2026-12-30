import { type ReactNode, useState } from 'react';
import { nowMs } from '../../../shared/clock.ts';
import { formatEur, updatedAt } from '../../domain/format.ts';
import { es } from '../../i18n/es.ts';

// D-21: the user chose to keep this 30 s button cooldown, together with the proxy's 30 s cache,
// to avoid Tricount 429s.
export const REFRESH_COOLDOWN_MS = 30_000;

type Props = {
  title: string;
  fetchedAt: string;
  isFetching: boolean;
  onRefresh(): void;
  onChange(): void;
  totalSpentMinor: number;
  entryCount: number;
  incomeExcludedCount: number;
  warnings: { unreadable: number; unknownStatus: number };
  // Extra controls in a row under the count line.
  actions?: ReactNode;
  // Injectable clock for the update time and the cooldown; tests pass one because fake timers do not
  // move Temporal.
  clock?: () => number;
};

// D-02 title, D-06 refresh and the time of the last update, D-09 phone-first.
export function Header({
  title,
  fetchedAt,
  isFetching,
  onRefresh,
  onChange,
  totalSpentMinor,
  entryCount,
  incomeExcludedCount,
  warnings,
  actions,
  clock,
}: Props) {
  const readClock = clock ?? nowMs;
  const [lastRefreshAt, setLastRefreshAt] = useState<number | null>(null);
  const [tooSoon, setTooSoon] = useState(false);
  const updated = updatedAt(fetchedAt, readClock());

  // No timer: the cooldown is judged at the press, against the time of the previous accepted press.
  // A press inside the window does not refresh and shows a hint instead.
  function refresh() {
    const now = readClock();
    if (lastRefreshAt !== null && now - lastRefreshAt < REFRESH_COOLDOWN_MS) {
      setTooSoon(true);
      return;
    }
    setTooSoon(false);
    setLastRefreshAt(now);
    onRefresh();
  }

  return (
    <header className="space-y-1">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <button
          type="button"
          onClick={refresh}
          disabled={isFetching}
          className="rounded border border-gray-300 px-2 py-1 disabled:opacity-50"
        >
          <span aria-hidden="true">{es.refreshGlyph}</span> {es.refresh}
        </button>
        <span className="text-gray-600">
          {updated.day === null
            ? es.updatedToday(updated.time)
            : es.updatedOn(updated.day, updated.time)}
        </span>
        <button type="button" onClick={onChange} className="text-blue-700 underline">
          {es.change}
        </button>
      </div>
      {tooSoon && (
        <p role="status" className="text-sm text-amber-800">
          {es.refreshCooldown}
        </p>
      )}
      <p className="text-lg font-semibold">{es.totalSpent(formatEur(totalSpentMinor))}</p>
      <p className="flex flex-wrap gap-x-3 text-sm text-gray-600">
        <span>{es.entries(entryCount)}</span>
        {incomeExcludedCount >= 1 && <span>{es.incomeExcluded(incomeExcludedCount)}</span>}
      </p>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      {warnings.unreadable > 0 && (
        <p className="text-sm text-amber-800">{es.unreadableWarning(warnings.unreadable)}</p>
      )}
      {warnings.unknownStatus > 0 && (
        <p className="text-sm text-amber-800">{es.unknownStatusWarning(warnings.unknownStatus)}</p>
      )}
    </header>
  );
}
