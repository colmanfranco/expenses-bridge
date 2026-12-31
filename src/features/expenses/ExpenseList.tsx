import { useMemo, useState } from 'react';
import { todayIso } from '../../../shared/clock.ts';
import { type Category, categoryById, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import {
  type CategorizedRow,
  keepsCustomText,
  scopeCount,
  storedCategoryId,
  writeSetForName,
} from '../../domain/categorize.ts';
import type { Filters } from '../../domain/filter.ts';
import { monthLabel } from '../../domain/format.ts';
import { dataYears, defaultYear, monthsOfYear } from '../../domain/list.ts';
import { labelKey } from '../../domain/names.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { categorizeWithDerived, paletteFor, toTricount } from '../../domain/tricountCategory.ts';
import { es } from '../../i18n/es.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { SegmentedControl } from '../../ui/SegmentedControl.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { useCategorized } from '../shell/useCategorized.ts';
import { useCategoryWrites } from '../writes/CategoryWrites.tsx';
import { CategorySheet } from './CategorySheet.tsx';
import { FilteredExpenses } from './FilteredExpenses.tsx';
import { MonthGrid } from './MonthGrid.tsx';
import { PushPreview } from './PushPreview.tsx';
import { ReviewSheet } from './ReviewSheet.tsx';
import { SuggestionStrip } from './SuggestionStrip.tsx';

// The id is random so categories made at the same time on two devices never collide; it matches
// the id format of the stored schema (tagsDataSchema). The color is the label's (D-12).
function newCategory(label: string): Category {
  return { id: `cus:${crypto.randomUUID()}`, label, color: paletteFor(labelKey(label)) };
}

export type View = 'month' | 'all';

// `today` is injected by tests; otherwise the clock is read once on mount. It picks the year Por mes opens on.
export function ExpenseList({
  ledger,
  token,
  today,
  view: controlledView,
  onViewChange,
  filters,
  onFiltersChange,
  focusSummary,
}: {
  ledger: Ledger;
  token: string;
  today?: string;
  // Optionally controlled by the Shell so a drill-down from Resumen can set them and they survive a
  // tab switch (D-05). Absent: the list keeps its own state. `filters` belong to the 'Todos' list.
  view?: View;
  onViewChange?(view: View): void;
  filters?: Filters;
  onFiltersChange?(filters: Filters): void;
  focusSummary?: { current: boolean };
}) {
  // Plain state: the view, the year and the open month are never persisted.
  const [ownView, setOwnView] = useState<View>('month');
  const view = controlledView ?? ownView;
  const setView = onViewChange ?? setOwnView;
  const [chosenYear, setChosenYear] = useState<number | null>(null);
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  const [todayValue] = useState(() => today ?? todayIso());
  const tags = useTags(token);
  const createCategory = useTagsStore((s) => s.createCategory);
  const { writeOne, startBulk } = useCategoryWrites();
  const [reviewOpen, setReviewOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  // A live region announces only when its text changes. A repeat of the same text gets an invisible
  // zero-width space that alternates, so the DOM changes and screen readers announce it again.
  const announce = (text: string) =>
    setAnnouncement((previous) => (previous === text ? `${text}\u200b` : text));
  const [target, setTarget] = useState<CategorizedRow | null>(null);
  // Tricount's own custom text first, then the categories only this device knows (D-11): derived on
  // every render, never stored. Every picker, label lookup and resolver below reads this one list.
  // The strip's `pending` ignores any filter and nothing here is stored (D-12).
  const { custom, rows, pending } = useCategorized(ledger, token);
  const years = useMemo(() => dataYears(ledger.rows), [ledger.rows]);
  // A refresh that drops the chosen year falls back to the default without syncing state.
  const year =
    chosenYear !== null && years.includes(chosenYear) ? chosenYear : defaultYear(years, todayValue);
  const months = useMemo(() => monthsOfYear(rows, year), [rows, year]);
  // Derived on every render from the categorized rows, so tagging inside the sheet updates its pills.
  const openGroup = months.find((group) => group.month === openMonth && group.rows.length > 0);

  // 'Todos' (D-02): the write set is computed from the same `rows` the count was shown from, and never
  // filtered further. One expense is a single optimistic write; more run as a paced bulk (D-17), whose
  // 'Reintentar' plans again from freshly loaded data.
  const writeName = (row: CategorizedRow, categoryId: string, label: string) => {
    const set = writeSetForName(rows, row.nameKey, categoryId);
    const [only] = set;
    if (only === undefined) return;
    if (set.length === 1) {
      writeOne(only.id, categoryId, label);
      return;
    }
    startBulk({
      title: es.bulkTitle(row.name),
      plan: (snapshot) =>
        writeSetForName(
          categorizeWithDerived(normalize(snapshot).rows, tags.customCategories),
          row.nameKey,
          categoryId,
        )
          // A row that gained custom text since the sheet opened never gets OTHER (D-22 answer 1).
          .filter((member) => !(categoryId === 'OTHER' && keepsCustomText(member)))
          .map((member) => ({ entryId: member.id, ...toTricount(categoryId, label) })),
    });
  };

  // The review's confirm (D-05): the rows of each ticked name that still show a suggestion, written
  // with the chosen category. A single expense is one optimistic write; more run as a paced bulk
  // (D-17), whose 'Reintentar' plans again from freshly loaded data, so a row that gained a Tricount
  // category meanwhile drops out. Unticked names and stored categories are never in the set (D-05).
  const confirmReview = (choices: { nameKey: string; categoryId: string }[]) => {
    setReviewOpen(false);
    const suggestionWrites = (all: readonly CategorizedRow[]) =>
      choices.flatMap(({ nameKey, categoryId }) => {
        const label = categoryById(categoryId, custom)?.label ?? es.uncategorized;
        return all
          .filter(
            (row) =>
              row.kind === 'expense' &&
              row.nameKey === nameKey &&
              row.source === 'suggestion' &&
              // The review picker can still offer OTHER; such a row keeps its suggestion and is not
              // written (D-22 answer 1).
              !(categoryId === 'OTHER' && keepsCustomText(row)),
          )
          .map((row) => ({ id: row.id, categoryId, label }));
      });
    const [only, ...rest] = suggestionWrites(rows);
    if (only === undefined) return;
    if (rest.length === 0) {
      writeOne(only.id, only.categoryId, only.label);
      return;
    }
    startBulk({
      title: es.reviewTitleBulk,
      plan: (snapshot) =>
        suggestionWrites(
          categorizeWithDerived(normalize(snapshot).rows, tags.customCategories),
        ).map((write) => ({
          entryId: write.id,
          ...toTricount(write.categoryId, write.label),
        })),
    });
  };

  if (ledger.rows.length === 0) {
    return <p className="text-gray-600">{es.noMovements}</p>;
  }

  return (
    <div className="space-y-3">
      {(Object.keys(tags.nameRules).length > 0 || Object.keys(tags.exceptions).length > 0) && (
        <PushPreview token={token} rows={rows} tags={tags} />
      )}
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
          custom={custom}
          filters={filters}
          onFiltersChange={onFiltersChange}
          focusSummary={focusSummary}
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
          <FilteredExpenses rows={openGroup.rows} custom={custom} singleMonth onTag={setTarget} />
        </Sheet>
      )}
      {reviewOpen && (
        <ReviewSheet
          pending={pending}
          custom={custom}
          onConfirm={confirmReview}
          onClose={() => setReviewOpen(false)}
        />
      )}
      {target !== null && (
        <CategorySheet
          key={target.id}
          name={target.name}
          currentId={target.source === 'tricount' ? target.categoryId : null}
          custom={custom}
          countFor={(targetId) =>
            targetId === null
              ? scopeCount(rows, target.nameKey)
              : writeSetForName(rows, target.nameKey, targetId).length
          }
          // The user's rule is to disable OTHER for the whole name, never a partial write (D-22 answer 1).
          otherBlocked={(scope) =>
            scope === 'one'
              ? keepsCustomText(target)
              : writeSetForName(rows, target.nameKey, 'OTHER').some(keepsCustomText)
          }
          onPick={(id, scope) => {
            // 'Solo este' writes this one expense's category to Tricount (D-16); a pick equal to what
            // Tricount already stores sends nothing. 'Todos' writes the category to every expense of
            // the name now and stores no rule (D-01).
            const label = categoryById(id, custom)?.label ?? es.uncategorized;
            if (scope === 'one') {
              if (storedCategoryId(target) !== (id === UNCATEGORIZED_ID ? null : id)) {
                writeOne(target.id, id, label);
              }
            } else writeName(target, id, label);
            announce(es.tagAnnouncement(target.name, label));
            setTarget(null);
          }}
          onCreate={(label, scope) => {
            const created = newCategory(label);
            // The category stays on this device; the expenses get it in Tricount as custom text.
            createCategory(token, created);
            if (scope === 'one') writeOne(target.id, created.id, label);
            else writeName(target, created.id, label);
            announce(es.tagAnnouncement(target.name, label));
            setTarget(null);
          }}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}
