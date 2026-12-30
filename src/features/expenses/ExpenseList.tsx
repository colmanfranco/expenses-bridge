import { useMemo, useState } from 'react';
import { type CategorizedRow, categorizeRows } from '../../domain/categorize.ts';
import { formatEur, monthLabel } from '../../domain/format.ts';
import { groupByMonth, sortExpenses } from '../../domain/list.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { CategorySheet } from './CategorySheet.tsx';
import { ExpenseRow } from './ExpenseRow.tsx';

type SortBy = 'date' | 'amount';

// D-10: all rows (no pagination). 'date' groups them under month headers, newest first; 'amount'
// is one flat list without headers (EXP-03).
export function ExpenseList({ ledger, token }: { ledger: Ledger; token: string }) {
  const [sortBy, setSortBy] = useState<SortBy>('date');
  const tags = useTags(token);
  const assignName = useTagsStore((s) => s.assignName);
  const [target, setTarget] = useState<CategorizedRow | null>(null);
  const rows = useMemo(() => categorizeRows(ledger.rows, tags), [ledger.rows, tags]);

  if (ledger.rows.length === 0) {
    return <p className="text-gray-600">{es.noMovements}</p>;
  }

  const options: { by: SortBy; label: string }[] = [
    { by: 'date', label: es.sortDate },
    { by: 'amount', label: es.sortAmount },
  ];

  return (
    <div className="space-y-3">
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
      {target !== null && (
        <CategorySheet
          name={target.name}
          currentId={
            target.source === 'rule' || target.source === 'exception' ? target.categoryId : null
          }
          custom={tags.customCategories}
          onPick={(id) => {
            assignName(token, target.nameKey, id);
            setTarget(null);
          }}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}
