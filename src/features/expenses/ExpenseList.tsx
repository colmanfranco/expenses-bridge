import { useMemo, useState } from 'react';
import { categoryById } from '../../domain/categories.ts';
import {
  type CategorizedRow,
  categorizeRows,
  pendingSuggestions,
  scopeCount,
} from '../../domain/categorize.ts';
import { formatEur, monthLabel } from '../../domain/format.ts';
import { groupByMonth, sortExpenses } from '../../domain/list.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { CategorySheet } from './CategorySheet.tsx';
import { ExpenseRow } from './ExpenseRow.tsx';
import { ReviewSheet } from './ReviewSheet.tsx';
import { SuggestionStrip } from './SuggestionStrip.tsx';

type SortBy = 'date' | 'amount';

// D-10: all rows (no pagination). 'date' groups them under month headers, newest first; 'amount'
// is one flat list without headers (EXP-03).
export function ExpenseList({ ledger, token }: { ledger: Ledger; token: string }) {
  const [sortBy, setSortBy] = useState<SortBy>('date');
  const tags = useTags(token);
  const assignName = useTagsStore((s) => s.assignName);
  const setException = useTagsStore((s) => s.setException);
  const confirmSuggestions = useTagsStore((s) => s.confirmSuggestions);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [target, setTarget] = useState<CategorizedRow | null>(null);
  const rows = useMemo(() => categorizeRows(ledger.rows, tags), [ledger.rows, tags]);
  // Derived over every row: the strip ignores any filter and nothing here is stored (D-12).
  const pending = useMemo(() => pendingSuggestions(rows), [rows]);

  if (ledger.rows.length === 0) {
    return <p className="text-gray-600">{es.noMovements}</p>;
  }

  const options: { by: SortBy; label: string }[] = [
    { by: 'date', label: es.sortDate },
    { by: 'amount', label: es.sortAmount },
  ];

  return (
    <div className="space-y-3">
      <SuggestionStrip count={pending.length} onOpen={() => setReviewOpen(true)} />
      <div className="flex items-center gap-2 text-sm">
        {options.map(({ by, label }) => (
          <button
            key={by}
            type="button"
            aria-pressed={sortBy === by}
            onClick={() => setSortBy(by)}
            className={`rounded border px-2 py-1 ${
              sortBy === by ? 'border-black bg-black text-white' : 'border-gray-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {sortBy === 'amount' ? (
        <ul>
          {sortExpenses(rows, 'amount').map((row) => (
            <ExpenseRow key={row.id} row={row} custom={tags.customCategories} onTag={setTarget} />
          ))}
        </ul>
      ) : (
        groupByMonth(rows).map((group) => (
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
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}
