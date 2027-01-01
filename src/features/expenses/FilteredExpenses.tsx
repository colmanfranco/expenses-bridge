import { useMemo, useState } from 'react';
import { type Category, knownCategoryIds } from '../../domain/categories.ts';
import type { CategorizedRow } from '../../domain/categorize.ts';
import {
  EMPTY_FILTERS,
  type Filters,
  filterRows,
  isFiltering,
  summarize,
} from '../../domain/filter.ts';
import { formatEur, monthLabel } from '../../domain/format.ts';
import { groupByMonth, sortExpenses } from '../../domain/list.ts';
import { es } from '../../i18n/es.ts';
import { ExpenseRow } from './ExpenseRow.tsx';
import { FilterBar } from './FilterBar.tsx';

// D-10: all rows (no pagination), always by date, newest first (the sort by amount was dropped in
// quick 261231-qjx). They are grouped under month headers; `singleMonth` (the month sheet) is one
// flat list without headers and without the period filter, because the sheet title already names
// the month.
export function FilteredExpenses({
  rows,
  custom,
  singleMonth = false,
  stops,
  filters: controlled,
  onFiltersChange,
  focusSummary,
  onTag,
}: {
  rows: readonly CategorizedRow[];
  custom: readonly Category[];
  singleMonth?: boolean;
  // The amount ladder of the whole tricount, not of `rows` (D-07).
  stops: readonly number[];
  // Optionally controlled (the Shell keeps the Todos filters across tabs, D-05); both absent: own state.
  filters?: Filters;
  onFiltersChange?(filters: Filters): void;
  focusSummary?: { current: boolean };
  onTag(row: CategorizedRow): void;
}) {
  // Search and filters are plain state of the list: never persisted, reset on reload (D-07).
  const [ownFilters, setOwnFilters] = useState(EMPTY_FILTERS);
  const chosenFilters = controlled ?? ownFilters;
  const setFilters = onFiltersChange ?? setOwnFilters;
  const known = useMemo(() => knownCategoryIds(custom), [custom]);
  // A chosen category can disappear (deleted on the Categorías screen). The select has no option
  // for it and shows the default, so it counts as unset: derived here, never synced into state.
  const filters = useMemo(
    () =>
      chosenFilters.categoryId !== null && !known.has(chosenFilters.categoryId)
        ? { ...chosenFilters, categoryId: null }
        : chosenFilters,
    [chosenFilters, known],
  );
  const visible = useMemo(() => filterRows(rows, filters), [rows, filters]);

  const filtering = isFiltering(filters);
  const shown = summarize(visible);

  return (
    <div className="space-y-3">
      <FilterBar
        filters={filters}
        onChange={setFilters}
        custom={custom}
        summary={filtering ? es.rowsSummary(shown.count, formatEur(shown.totalMinor)) : null}
        showPeriod={!singleMonth}
        stops={stops}
        focusSummary={focusSummary}
      />
      {visible.length === 0 ? (
        <div className="space-y-2 py-6">
          <h2 className="text-base font-semibold">{es.noMatchTitle}</h2>
          <p className="text-sm text-gray-600">{es.noMatchBody}</p>
          <button
            type="button"
            onClick={() => setFilters(EMPTY_FILTERS)}
            className="min-h-11 cursor-pointer rounded border border-gray-300 px-3 text-sm font-semibold motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.clearFilters}
          </button>
        </div>
      ) : singleMonth ? (
        <ul>
          {sortExpenses(visible).map((row) => (
            <ExpenseRow key={row.id} row={row} custom={custom} onTag={onTag} />
          ))}
        </ul>
      ) : (
        groupByMonth(visible).map((group) => (
          <section key={group.month}>
            <h2 className="sticky top-0 border-b border-gray-200 bg-surface py-1 font-semibold">
              {`${monthLabel(group.month)} · ${formatEur(group.totalMinor)}`}
            </h2>
            <ul>
              {group.rows.map((row) => (
                <ExpenseRow key={row.id} row={row} custom={custom} onTag={onTag} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
