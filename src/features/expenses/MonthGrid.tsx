import type { CategorizedRow } from '../../domain/categorize.ts';
import { formatEur, monthName } from '../../domain/format.ts';
import type { MonthGroup } from '../../domain/list.ts';
import { es } from '../../i18n/es.ts';
import { ChevronLeftIcon, ChevronRightIcon } from '../../ui/icons.tsx';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
const TILE = 'flex min-h-11 flex-col items-start justify-center gap-1 rounded-lg border px-2 py-2';

// Year navigator over the 12 month tiles of that year (Por mes view). The arrows reach only years
// that have rows, so gaps are skipped. A month with rows opens its sheet; one without is a dimmed,
// non-interactive "Sin gastos" tile.
export function MonthGrid({
  year,
  years,
  months,
  onYear,
  onOpen,
}: {
  year: number;
  years: readonly number[];
  months: readonly MonthGroup<CategorizedRow>[];
  onYear(year: number): void;
  onOpen(month: string): void;
}) {
  const index = years.indexOf(year);
  const prev = years[index - 1];
  const next = years[index + 1];
  const arrow = `inline-flex size-11 items-center justify-center rounded border border-gray-300 enabled:cursor-pointer motion-safe:transition-colors enabled:hover:bg-gray-100 enabled:active:bg-gray-200 disabled:opacity-50 ${FOCUS}`;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={es.prevYear}
          disabled={prev === undefined}
          onClick={() => prev !== undefined && onYear(prev)}
          className={arrow}
        >
          <ChevronLeftIcon />
        </button>
        <h2 aria-live="polite" className="text-lg font-semibold tabular-nums">
          {year}
        </h2>
        <button
          type="button"
          aria-label={es.nextYear}
          disabled={next === undefined}
          onClick={() => next !== undefined && onYear(next)}
          className={arrow}
        >
          <ChevronRightIcon />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {months.map((group) =>
          group.rows.length > 0 ? (
            <button
              key={group.month}
              type="button"
              onClick={() => onOpen(group.month)}
              className={`${TILE} cursor-pointer border-gray-300 bg-surface text-left motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 ${FOCUS}`}
            >
              <span className="text-sm font-semibold capitalize">{monthName(group.month)}</span>{' '}
              <span className="whitespace-nowrap text-sm tabular-nums">
                {formatEur(group.totalMinor)}
              </span>
            </button>
          ) : (
            <div key={group.month} className={`${TILE} border-gray-200 bg-gray-50 opacity-60`}>
              <span className="text-sm font-semibold capitalize">{monthName(group.month)}</span>
              <span className="text-sm text-gray-600">{es.noExpenses}</span>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
