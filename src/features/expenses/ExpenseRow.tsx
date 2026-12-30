import { dayLabel, formatEur } from '../../domain/format.ts';
import type { LedgerRow } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';

const BADGE: Record<NonNullable<LedgerRow['excludedReason']>, string> = {
  income: es.badgeIncome,
  transfer: es.badgeTransfer,
  status: es.badgeNotCounted,
  currency: es.badgeNotCounted,
  unknown: es.badgeNotCounted,
};

// D-09 phone-first, D-11 greyed rows with a badge when a row does not count, D-12 layout. The
// description and payer name are untrusted text: React text nodes only, never raw HTML.
export function ExpenseRow({ row }: { row: LedgerRow }) {
  return (
    <li className={`border-b border-gray-100 py-2 ${row.counts ? '' : 'opacity-60'}`}>
      <div className="flex items-baseline justify-between gap-3">
        {/* The name leaves room beside it for the Phase 2 category pill. */}
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-bold">{row.name}</span>
          {row.excludedReason !== null && (
            <span className="shrink-0 rounded bg-gray-200 px-1.5 py-0.5 text-xs text-gray-700">
              {BADGE[row.excludedReason]}
            </span>
          )}
        </span>
        <span className="shrink-0 tabular-nums">{formatEur(row.amountMinor)}</span>
      </div>
      <div className="text-xs text-gray-600">
        {`${dayLabel(row.date)} · ${es.paidBy(row.payerName)}`}
      </div>
    </li>
  );
}
