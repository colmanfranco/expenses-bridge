import { useState } from 'react';
import { formatEur, monthLabel } from '../../domain/format.ts';
import { groupByMonth, sortExpenses } from '../../domain/list.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { ExpenseRow } from './ExpenseRow.tsx';

type SortBy = 'date' | 'amount';

// D-10: all rows (no pagination). 'date' groups them under month headers, newest first; 'amount'
// is one flat list without headers (EXP-03).
export function ExpenseList({ ledger }: { ledger: Ledger }) {
  const [sortBy, setSortBy] = useState<SortBy>('date');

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
          {sortExpenses(ledger.rows, 'amount').map((row) => (
            <ExpenseRow key={row.id} row={row} />
          ))}
        </ul>
      ) : (
        groupByMonth(ledger.rows).map((group) => (
          <section key={group.month}>
            <h2 className="sticky top-0 border-b border-gray-200 bg-white py-1 font-semibold">
              {`${monthLabel(group.month)} · ${formatEur(group.totalMinor)}`}
            </h2>
            <ul>
              {group.rows.map((row) => (
                <ExpenseRow key={row.id} row={row} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
