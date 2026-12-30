import { dayLabel, formatEur, monthLabel } from '../../domain/format.ts';
import { groupByMonth } from '../../domain/list.ts';
import type { Ledger } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';

// D-10: all rows under month headers (newest first), no pagination. Descriptions and names are
// untrusted text and only ever rendered as React text nodes.
export function ExpenseList({ ledger }: { ledger: Ledger }) {
  if (ledger.rows.length === 0) {
    return <p className="text-gray-600">{es.noMovements}</p>;
  }
  return (
    <div className="space-y-4">
      {groupByMonth(ledger.rows).map((group) => (
        <section key={group.month}>
          <h2 className="sticky top-0 border-b border-gray-200 bg-white py-1 font-semibold">
            {`${monthLabel(group.month)} · ${formatEur(group.totalMinor)}`}
          </h2>
          <ul>
            {group.rows.map((row) => (
              <li key={row.id} className="border-b border-gray-100 py-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-bold">{row.name}</span>
                  <span className="tabular-nums">{formatEur(row.amountMinor)}</span>
                </div>
                <div className="text-xs text-gray-600">
                  {`${dayLabel(row.date)} · pagó ${row.payerName}`}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
