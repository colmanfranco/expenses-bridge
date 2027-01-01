import { useMemo, useState } from 'react';
import { expenseStops } from '../../domain/amount.ts';
import { knownCategoryIds } from '../../domain/categories.ts';
import { activeFilterCount, type Filters, summarize } from '../../domain/filter.ts';
import { formatEur } from '../../domain/format.ts';
import {
  biggestExpenses,
  buildMonths,
  categoryDrill,
  categoryTotals,
  countedRows,
  EMPTY_INSIGHT_FILTERS,
  type InsightFilters,
  monthDrill,
  monthOverMonth,
  monthStats,
  nameDrill,
  payerTotals,
  suggestionMinor,
  topMonths,
  topNames,
  yearOverYear,
} from '../../domain/insights.ts';
import { dataYears, defaultYear } from '../../domain/list.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { ChevronRightIcon } from '../../ui/icons.tsx';
import { ReviewHost } from '../expenses/ReviewHost.tsx';
import { FilterButton, FilterSheet, filterParts } from '../filters/FilterSheet.tsx';
import { useCategorized } from '../shell/useCategorized.ts';
import { CategoryList } from './CategoryList.tsx';
import { MonthlyCard } from './MonthlyCard.tsx';
import { PayerCard } from './PayerCard.tsx';
import { StatsRow, Tile } from './StatsRow.tsx';
import { BiggestCard, TopMonthsCard, TopNamesCard } from './TopLists.tsx';

// A category that disappeared (deleted elsewhere) reads as no category filter. Derived at render,
// never written back into the Shell's state.
function withKnownCategory(filters: InsightFilters, known: ReadonlySet<string>): InsightFilters {
  return filters.categoryId === null || known.has(filters.categoryId)
    ? filters
    : { ...filters, categoryId: null };
}

// The Resumen page. It mounts only with a loaded ledger and makes no request of its own (it only
// reads the rows); every figure is derived from the one counted row set under the applied filters
// (D-08, D-05, D-06). The filter draft lives inside the filter sheet (D-03).
export function InsightsPage({
  ledger,
  token,
  filters: chosen,
  onFiltersChange,
  onDrill,
  today,
}: {
  ledger: Ledger;
  token: string;
  filters: InsightFilters;
  onFiltersChange(filters: InsightFilters): void;
  onDrill(filters: Filters): void;
  today: string;
}) {
  const { custom, rows, pending } = useCategorized(ledger, token);
  const [reviewOpen, setReviewOpen] = useState(false);
  const known = useMemo(() => knownCategoryIds(custom), [custom]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const filters = useMemo(() => withKnownCategory(chosen, known), [chosen, known]);
  const months = useMemo(() => buildMonths(rows, filters, today), [rows, filters, today]);
  const counted = useMemo(() => countedRows(rows, filters), [rows, filters]);
  const stats = useMemo(() => monthStats(months), [months]);
  const mom = useMemo(() => monthOverMonth(months), [months]);
  const yoy = useMemo(() => yearOverYear(rows, filters, months), [rows, filters, months]);
  const shown = useMemo(() => summarize(counted), [counted]);
  const suggested = useMemo(() => suggestionMinor(counted), [counted]);
  const order = useMemo(() => categoryTotals(counted), [counted]);
  const payers = useMemo(() => payerTotals(counted), [counted]);
  const topMonthItems = useMemo(
    () => topMonths(months, stats.averageMinor),
    [months, stats.averageMinor],
  );
  const nameItems = useMemo(() => topNames(counted), [counted]);
  const biggest = useMemo(() => biggestExpenses(counted), [counted]);
  // The amount ladder of the whole loaded tricount (D-07), not of the filtered rows.
  const stops = useMemo(() => expenseStops(rows), [rows]);
  // No counted spending in the whole tricount: there is nothing to chart (the months over the empty
  // filters would be []).
  const hasSpending = useMemo(() => countedRows(rows, EMPTY_INSIGHT_FILTERS).length > 0, [rows]);
  // The year view of Gasto por mes (D-05, D-13): plain view state next to the applied filters, never
  // persisted and never part of them. The years offered do not follow the filters, so the stepper
  // does not jump; a chosen year that is no longer offered falls back at render, with no effect.
  const years = useMemo(() => dataYears(countedRows(rows, EMPTY_INSIGHT_FILTERS)), [rows]);
  const [chosenYear, setChosenYear] = useState<number | null>(null);
  const year =
    chosenYear !== null && years.includes(chosenYear) ? chosenYear : defaultYear(years, today);
  const [chosenCompare, setChosenCompare] = useState<number | null>(null);
  const compareYear =
    chosenCompare !== null && chosenCompare !== year && years.includes(chosenCompare)
      ? chosenCompare
      : null;

  if (!hasSpending) return <p className="text-gray-600">{es.nothingToSummarize}</p>;

  const { from, to } = filters.period;
  const filterCount = activeFilterCount({ query: '', ...filters });

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Tile
            large
            label={es.statTotal}
            value={formatEur(shown.totalMinor)}
            sub={es.statCount(shown.count)}
          />
        </div>
        <FilterButton count={filterCount} onClick={() => setSheetOpen(true)} />
      </div>
      {sheetOpen && (
        <FilterSheet
          values={filters}
          custom={custom}
          showPeriod
          stops={stops}
          onApply={(values) => {
            onFiltersChange({ ...filters, ...values });
            setSheetOpen(false);
          }}
          onClose={() => setSheetOpen(false)}
        />
      )}
      {/* The live region is always mounted and only its content comes and goes, so the first applied
          filter is announced too. Empty, it adds no spacing. */}
      <div aria-live="polite" className="text-sm text-gray-600 empty:mb-0">
        {filterCount > 0 && (
          <>
            <p className="text-gray-900 wrap-break-word">
              {filterParts(filters, custom).join(' · ')}
            </p>
            <button
              type="button"
              onClick={() => onFiltersChange(EMPTY_INSIGHT_FILTERS)}
              className="min-h-11 -mx-2 cursor-pointer rounded px-2 font-semibold text-accent underline motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {es.clearFilters}
            </button>
          </>
        )}
      </div>
      {counted.length === 0 ? (
        <div className="space-y-2 py-6">
          <h2 className="text-base font-semibold">{es.summaryEmptyTitle}</h2>
          <p className="text-sm text-gray-600">
            {from !== null && to !== null && from > to
              ? es.summaryReversedBody
              : es.summaryEmptyBody}
          </p>
          <button
            type="button"
            onClick={() => onFiltersChange(EMPTY_INSIGHT_FILTERS)}
            className="min-h-11 cursor-pointer rounded border border-gray-300 px-3 text-sm font-semibold motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.clearFilters}
          </button>
        </div>
      ) : (
        <>
          <StatsRow stats={stats} mom={mom} yoy={yoy} />
          {suggested > 0 && (
            <button
              type="button"
              aria-label={es.reviewLabel}
              onClick={() => setReviewOpen(true)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded border border-gray-300 bg-gray-50 px-4 text-left text-sm motion-safe:transition-colors hover:bg-gray-200 active:bg-gray-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="min-w-0 flex-1 wrap-break-word">
                {es.suggestionNote(formatEur(suggested))}
                <span className="font-semibold">{es.reviewAction}</span>
              </span>
              <ChevronRightIcon />
            </button>
          )}
          <MonthlyCard
            months={months}
            year={year}
            years={years}
            compareYear={compareYear}
            onYear={setChosenYear}
            onCompare={setChosenCompare}
            today={today}
            custom={custom}
            onMonthDrill={(month) => onDrill(monthDrill(filters, month))}
          />
          <CategoryList
            totals={order}
            custom={custom}
            onPick={(id) => onDrill(categoryDrill(filters, id))}
          />
          <PayerCard
            payers={payers}
            months={months}
            memberNames={ledger.memberNames}
            year={year}
            today={today}
          />
          <TopMonthsCard
            items={topMonthItems}
            onPick={(month) => onDrill(monthDrill(filters, month))}
          />
          <TopNamesCard items={nameItems} onPick={(label) => onDrill(nameDrill(filters, label))} />
          <BiggestCard
            rows={biggest}
            custom={custom}
            onPick={(name) => onDrill(nameDrill(filters, name))}
          />
        </>
      )}
      {reviewOpen && (
        <ReviewHost
          token={token}
          rows={rows}
          custom={custom}
          pending={pending}
          onClose={() => setReviewOpen(false)}
        />
      )}
    </div>
  );
}
