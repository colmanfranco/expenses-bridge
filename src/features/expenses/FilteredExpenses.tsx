import { useMemo, useState } from 'react';
import type { Category } from '../../domain/categories.ts';
import { type CategorizedRow, resolveContext } from '../../domain/categorize.ts';
import {
  EMPTY_FILTERS,
  filterRows,
  isFiltering,
  periodMonths,
  summarize,
} from '../../domain/filter.ts';
import { formatEur, monthLabel } from '../../domain/format.ts';
import { groupByMonth, sortExpenses } from '../../domain/list.ts';
import { es } from '../../i18n/es.ts';
import { SegmentedControl } from '../../ui/SegmentedControl.tsx';
import { ExpenseRow } from './ExpenseRow.tsx';
import { FilterBar } from './FilterBar.tsx';

type SortBy = 'date' | 'amount';

// D-10: all rows (no pagination). 'date' groups them under month headers, newest first; 'amount'
// is one flat list without headers (EXP-03). `singleMonth` (the month sheet) is always one flat list
// without headers and without the period filter, because the sheet title already names the month.
// `today` feeds the period presets (EXP-02).
export function FilteredExpenses({
  rows,
  memberNames,
  custom,
  today,
  singleMonth = false,
  onTag,
}: {
  rows: readonly CategorizedRow[];
  memberNames: readonly string[];
  custom: readonly Category[];
  today: string;
  singleMonth?: boolean;
  onTag(row: CategorizedRow): void;
}) {
  const [sortBy, setSortBy] = useState<SortBy>('date');
  // Search and filters are plain state of the list: never persisted, reset on reload (D-07).
  const [chosenFilters, setFilters] = useState(EMPTY_FILTERS);
  const months = useMemo(() => periodMonths(rows), [rows]);
  const known = useMemo(() => resolveContext(custom).known, [custom]);
  // A chosen category, payer or month can disappear (a category deleted on the Categorías screen, a
  // refresh that drops the last expense of a month or a payer). The select has no option for it and
  // shows the default, so it counts as unset: derived here, never synced into state.
  const filters = useMemo(() => {
    let next = chosenFilters;
    if (next.categoryId !== null && !known.has(next.categoryId))
      next = { ...next, categoryId: null };
    if (next.payerName !== null && !memberNames.includes(next.payerName))
      next = { ...next, payerName: null };
    if (next.period.startsWith('month:') && !months.includes(next.period.slice('month:'.length)))
      next = { ...next, period: 'all' };
    return next;
  }, [chosenFilters, known, memberNames, months]);
  const visible = useMemo(() => filterRows(rows, filters, today), [rows, filters, today]);

  const filtering = isFiltering(filters);
  const shown = summarize(visible);

  return (
    <div className="space-y-3">
      <FilterBar
        filters={filters}
        onChange={setFilters}
        memberNames={memberNames}
        months={months}
        custom={custom}
        sortControl={
          <SegmentedControl<SortBy>
            legend={es.sortBy}
            value={sortBy}
            options={[
              { value: 'date', label: es.sortDate },
              { value: 'amount', label: es.sortAmount },
            ]}
            onChange={setSortBy}
          />
        }
        summary={filtering ? es.rowsSummary(shown.count, formatEur(shown.totalMinor)) : null}
        showPeriod={!singleMonth}
      />
      {visible.length === 0 ? (
        <div className="space-y-2 py-6">
          <h2 className="text-base font-semibold">{es.noMatchTitle}</h2>
          <p className="text-sm text-gray-600">{es.noMatchBody}</p>
          <button
            type="button"
            onClick={() => setFilters(EMPTY_FILTERS)}
            className="min-h-11 rounded border border-gray-300 px-3 text-sm font-semibold"
          >
            {es.clearFilters}
          </button>
        </div>
      ) : singleMonth || sortBy === 'amount' ? (
        <ul>
          {sortExpenses(visible, sortBy).map((row) => (
            <ExpenseRow key={row.id} row={row} custom={custom} onTag={onTag} />
          ))}
        </ul>
      ) : (
        groupByMonth(visible).map((group) => (
          <section key={group.month}>
            <h2 className="sticky top-0 border-b border-gray-200 bg-white py-1 font-semibold">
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
