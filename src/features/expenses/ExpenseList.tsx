import { useMemo, useState } from 'react';
import { todayIso } from '../../../shared/clock.ts';
import { type Category, categoryById, type PaletteId } from '../../domain/categories.ts';
import {
  type CategorizedRow,
  categorizeRows,
  pendingSuggestions,
  resolveContext,
  scopeCount,
} from '../../domain/categorize.ts';
import {
  EMPTY_FILTERS,
  filterRows,
  isFiltering,
  periodMonths,
  summarize,
} from '../../domain/filter.ts';
import { formatEur, monthLabel } from '../../domain/format.ts';
import { groupByMonth, sortExpenses } from '../../domain/list.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { SegmentedControl } from '../../ui/SegmentedControl.tsx';
import { CategorySheet } from './CategorySheet.tsx';
import { ExpenseRow } from './ExpenseRow.tsx';
import { FilterBar } from './FilterBar.tsx';
import { ReviewSheet } from './ReviewSheet.tsx';
import { SuggestionStrip } from './SuggestionStrip.tsx';

// The id is random so categories made at the same time on two devices never collide; it matches
// the id format of the stored schema (tagsDataSchema).
function newCategory(label: string, color: PaletteId): Category {
  return { id: `cus:${crypto.randomUUID()}`, label, color };
}

type SortBy = 'date' | 'amount';

// D-10: all rows (no pagination). 'date' groups them under month headers, newest first; 'amount'
// is one flat list without headers (EXP-03).
// `today` is injected by tests; otherwise the clock is read once on mount (period presets, EXP-02).
export function ExpenseList({
  ledger,
  token,
  today,
}: {
  ledger: Ledger;
  token: string;
  today?: string;
}) {
  const [sortBy, setSortBy] = useState<SortBy>('date');
  const [todayValue] = useState(() => today ?? todayIso());
  // Search and filters are plain state of the list: never persisted, reset on reload (D-07).
  const [chosenFilters, setFilters] = useState(EMPTY_FILTERS);
  const tags = useTags(token);
  const assignName = useTagsStore((s) => s.assignName);
  const setException = useTagsStore((s) => s.setException);
  const confirmSuggestions = useTagsStore((s) => s.confirmSuggestions);
  const createCategory = useTagsStore((s) => s.createCategory);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [target, setTarget] = useState<CategorizedRow | null>(null);
  const rows = useMemo(() => categorizeRows(ledger.rows, tags), [ledger.rows, tags]);
  // Derived over every row: the strip ignores any filter and nothing here is stored (D-12).
  const pending = useMemo(() => pendingSuggestions(rows), [rows]);
  const months = useMemo(() => periodMonths(rows), [rows]);
  const known = useMemo(() => resolveContext(tags.customCategories).known, [tags.customCategories]);
  // A category deleted on the Categorías screen can still be the chosen filter. The select has no
  // option for it and shows "Todas", so it counts as unset: derived here, never synced into state.
  const filters = useMemo(
    () =>
      chosenFilters.categoryId !== null && !known.has(chosenFilters.categoryId)
        ? { ...chosenFilters, categoryId: null }
        : chosenFilters,
    [chosenFilters, known],
  );
  const visible = useMemo(() => filterRows(rows, filters, todayValue), [rows, filters, todayValue]);

  if (ledger.rows.length === 0) {
    return <p className="text-gray-600">{es.noMovements}</p>;
  }

  const filtering = isFiltering(filters);
  const shown = summarize(visible);

  return (
    <div className="space-y-3">
      <SuggestionStrip count={pending.length} onOpen={() => setReviewOpen(true)} />
      <FilterBar
        filters={filters}
        onChange={setFilters}
        memberNames={ledger.memberNames}
        months={months}
        custom={tags.customCategories}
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
      ) : sortBy === 'amount' ? (
        <ul>
          {sortExpenses(visible, 'amount').map((row) => (
            <ExpenseRow key={row.id} row={row} custom={tags.customCategories} onTag={setTarget} />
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
                <ExpenseRow
                  key={row.id}
                  row={row}
                  custom={tags.customCategories}
                  onTag={setTarget}
                />
              ))}
            </ul>
          </section>
        ))
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {reviewOpen && (
        <ReviewSheet
          pending={pending}
          custom={tags.customCategories}
          onConfirm={(choices) => {
            confirmSuggestions(token, choices);
            setReviewOpen(false);
          }}
          onClose={() => setReviewOpen(false)}
        />
      )}
      {target !== null && (
        <CategorySheet
          key={target.id}
          name={target.name}
          currentId={
            target.source === 'rule' || target.source === 'exception' ? target.categoryId : null
          }
          custom={tags.customCategories}
          scopeCount={scopeCount(rows, target.nameKey)}
          onPick={(id, scope) => {
            // 'Solo este' always writes an exception (D-06); 'Todos' writes the rule and clears this
            // row's own exception so it follows the rule again.
            if (scope === 'one') setException(token, target.id, id);
            else assignName(token, target.nameKey, id, target.id);
            const label = categoryById(id, tags.customCategories)?.label ?? es.uncategorized;
            setAnnouncement(es.tagAnnouncement(target.name, label));
            setTarget(null);
          }}
          onCreate={(label, color, scope) => {
            createCategory(
              token,
              newCategory(label, color),
              scope === 'one'
                ? { scope: 'one', rowId: target.id }
                : { scope: 'all', nameKey: target.nameKey, fromRowId: target.id },
            );
            setAnnouncement(es.tagAnnouncement(target.name, label));
            setTarget(null);
          }}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}
