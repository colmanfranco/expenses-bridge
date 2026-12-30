import { useMemo, useState } from 'react';
import { todayIso } from '../../../shared/clock.ts';
import { type Category, categoryById, type PaletteId } from '../../domain/categories.ts';
import {
  type CategorizedRow,
  categorizeRows,
  pendingSuggestions,
  scopeCount,
} from '../../domain/categorize.ts';
import { monthLabel } from '../../domain/format.ts';
import { dataYears, defaultYear, monthsOfYear } from '../../domain/list.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { SegmentedControl } from '../../ui/SegmentedControl.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { CategorySheet } from './CategorySheet.tsx';
import { FilteredExpenses } from './FilteredExpenses.tsx';
import { MonthGrid } from './MonthGrid.tsx';
import { ReviewSheet } from './ReviewSheet.tsx';
import { SuggestionStrip } from './SuggestionStrip.tsx';

// The id is random so categories made at the same time on two devices never collide; it matches
// the id format of the stored schema (tagsDataSchema).
function newCategory(label: string, color: PaletteId): Category {
  return { id: `cus:${crypto.randomUUID()}`, label, color };
}

type View = 'month' | 'all';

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
  // Plain state: the view, the year and the open month are never persisted.
  const [view, setView] = useState<View>('month');
  const [chosenYear, setChosenYear] = useState<number | null>(null);
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  const [todayValue] = useState(() => today ?? todayIso());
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
  const years = useMemo(() => dataYears(ledger.rows), [ledger.rows]);
  // A refresh that drops the chosen year falls back to the default without syncing state.
  const year =
    chosenYear !== null && years.includes(chosenYear) ? chosenYear : defaultYear(years, todayValue);
  const months = useMemo(() => monthsOfYear(rows, year), [rows, year]);
  // Derived on every render from the categorized rows, so tagging inside the sheet updates its pills.
  const openGroup = months.find((group) => group.month === openMonth && group.rows.length > 0);

  if (ledger.rows.length === 0) {
    return <p className="text-gray-600">{es.noMovements}</p>;
  }

  return (
    <div className="space-y-3">
      <SuggestionStrip count={pending.length} onOpen={() => setReviewOpen(true)} />
      <SegmentedControl<View>
        legend={es.view}
        value={view}
        options={[
          { value: 'month', label: es.viewByMonth },
          { value: 'all', label: es.viewAll },
        ]}
        onChange={setView}
        className="flex w-full"
      />
      {view === 'all' ? (
        <FilteredExpenses
          rows={rows}
          memberNames={ledger.memberNames}
          custom={tags.customCategories}
          today={todayValue}
          onTag={setTarget}
        />
      ) : (
        <MonthGrid
          year={year}
          years={years}
          months={months}
          onYear={setChosenYear}
          onOpen={setOpenMonth}
        />
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {openGroup !== undefined && (
        <Sheet
          title={monthLabel(openGroup.month)}
          variant="full"
          onClose={() => setOpenMonth(null)}
        >
          <FilteredExpenses
            rows={openGroup.rows}
            memberNames={ledger.memberNames}
            custom={tags.customCategories}
            today={todayValue}
            singleMonth
            onTag={setTarget}
          />
        </Sheet>
      )}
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
