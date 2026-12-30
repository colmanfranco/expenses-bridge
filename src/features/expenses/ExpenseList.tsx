import { useMemo, useState } from 'react';
import { todayIso } from '../../../shared/clock.ts';
import { type Category, categoryById, type PaletteId } from '../../domain/categories.ts';
import {
  type CategorizedRow,
  categorizeRows,
  pendingSuggestions,
  scopeCount,
} from '../../domain/categorize.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { CategorySheet } from './CategorySheet.tsx';
import { FilteredExpenses } from './FilteredExpenses.tsx';
import { ReviewSheet } from './ReviewSheet.tsx';
import { SuggestionStrip } from './SuggestionStrip.tsx';

// The id is random so categories made at the same time on two devices never collide; it matches
// the id format of the stored schema (tagsDataSchema).
function newCategory(label: string, color: PaletteId): Category {
  return { id: `cus:${crypto.randomUUID()}`, label, color };
}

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

  if (ledger.rows.length === 0) {
    return <p className="text-gray-600">{es.noMovements}</p>;
  }

  return (
    <div className="space-y-3">
      <SuggestionStrip count={pending.length} onOpen={() => setReviewOpen(true)} />
      <FilteredExpenses
        rows={rows}
        memberNames={ledger.memberNames}
        custom={tags.customCategories}
        today={todayValue}
        onTag={setTarget}
      />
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
