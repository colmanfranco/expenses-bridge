import { useMemo, useState } from 'react';
import { todayIso } from '../../../shared/clock.ts';
import {
  type Category,
  categoryById,
  type PaletteId,
  UNCATEGORIZED_ID,
} from '../../domain/categories.ts';
import {
  type CategorizedRow,
  categorizeRows,
  pendingSuggestions,
  scopeCount,
  storedCategoryId,
} from '../../domain/categorize.ts';
import { monthLabel } from '../../domain/format.ts';
import { dataYears, defaultYear, monthsOfYear } from '../../domain/list.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { SegmentedControl } from '../../ui/SegmentedControl.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { useCategoryWrites } from '../writes/CategoryWrites.tsx';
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
  const confirmSuggestions = useTagsStore((s) => s.confirmSuggestions);
  const createCategory = useTagsStore((s) => s.createCategory);
  const { writeOne } = useCategoryWrites();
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
            // 'Solo este' writes this one expense's category to Tricount (D-16); a pick equal to what
            // Tricount already stores sends nothing. 'Todos' writes the rule and clears this row's own
            // exception so it follows the rule again (until 02.1-07 moves it to Tricount too).
            const label = categoryById(id, tags.customCategories)?.label ?? es.uncategorized;
            if (scope === 'one') {
              if (storedCategoryId(target) !== (id === UNCATEGORIZED_ID ? null : id)) {
                writeOne(target.id, id, label);
              }
            } else assignName(token, target.nameKey, id, target.id);
            setAnnouncement(es.tagAnnouncement(target.name, label));
            setTarget(null);
          }}
          onCreate={(label, color, scope) => {
            const created = newCategory(label, color);
            if (scope === 'one') {
              // The category stays on this device; the expense gets it in Tricount as custom text.
              createCategory(token, created, null);
              writeOne(target.id, created.id, label);
            } else {
              createCategory(token, created, {
                scope: 'all',
                nameKey: target.nameKey,
                fromRowId: target.id,
              });
            }
            setAnnouncement(es.tagAnnouncement(target.name, label));
            setTarget(null);
          }}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}
