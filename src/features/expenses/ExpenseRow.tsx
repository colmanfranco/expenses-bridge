import { type Category, categoryById } from '../../domain/categories.ts';
import type { CategorizedRow } from '../../domain/categorize.ts';
import { dayLabel, formatEur } from '../../domain/format.ts';
import type { LedgerRow } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { CategoryPill } from './CategoryPill.tsx';

const BADGE: Record<NonNullable<LedgerRow['excludedReason']>, string> = {
  income: es.badgeIncome,
  transfer: es.badgeTransfer,
  status: es.badgeNotCounted,
  currency: es.badgeNotCounted,
  unknown: es.badgeNotCounted,
};

// D-09 phone-first, D-11 income and settle-up rows get a badge and no pill, D-12 layout. A row that
// does not count dims its name, badge, amount and meta, never the category pill (D-17). The
// description and payer name are untrusted text: React text nodes only, never raw HTML.
export function ExpenseRow({
  row,
  custom,
  onTag,
}: {
  row: CategorizedRow;
  custom: readonly Category[];
  onTag?: (row: CategorizedRow) => void;
}) {
  const dim = row.counts ? '' : 'opacity-60';
  return (
    <li className="border-b border-gray-100 py-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className={`flex min-w-0 items-baseline gap-2 ${dim}`}>
          <span className="truncate font-semibold">{row.name}</span>
          {row.excludedReason !== null && (
            <span className="shrink-0 rounded bg-gray-200 px-2 py-1 text-sm text-gray-700">
              {BADGE[row.excludedReason]}
            </span>
          )}
        </span>
        <span className={`shrink-0 tabular-nums ${dim}`}>{formatEur(row.amountMinor)}</span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className={`min-w-0 truncate text-sm text-gray-600 ${dim}`}>
          {`${dayLabel(row.date)} · ${es.paidBy(row.payerName)}`}
        </span>
        {row.kind === 'expense' && (
          <span className="max-w-[60%] shrink-0">
            <CategoryPill
              resolved={row}
              category={categoryById(row.categoryId, custom)}
              name={row.name}
              onPress={onTag && row.source !== 'tricount' ? () => onTag(row) : undefined}
            />
          </span>
        )}
      </div>
      {row.source === 'tricount' && <p className="text-sm text-gray-600">{es.fromTricount}</p>}
    </li>
  );
}
