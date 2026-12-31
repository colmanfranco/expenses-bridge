import { type Category, categoryById, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import { formatEur, formatShare, monthLabel } from '../../domain/format.ts';
import { type MonthBucket, share } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';
import { Sheet } from '../../ui/Sheet.tsx';

// Sin categoría is never a solid grey (D-17): the same 45-degree hatch as the other charts, a module
// constant so no data reaches a style string.
const HATCH_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(45deg, var(--color-gray-500) 0 2px, transparent 2px 6px)',
};

// The breakdown of one month (D-10, INS-01): its total, its expense count and one row per category
// with spending, largest first. The rows are read-only. 'Ver gastos' hands the month back to the
// caller, which closes the sheet and opens Gastos for it (INS-09). Labels are text nodes; a category
// that no longer resolves reads as Sin categoría, like the category list.
export function MonthSheet({
  months,
  month,
  custom,
  onSeeExpenses,
  onClose,
}: {
  months: readonly MonthBucket[];
  month: string;
  custom: readonly Category[];
  onSeeExpenses(month: string): void;
  onClose(): void;
}) {
  const bucket = months.find((candidate) => candidate.month === month);
  if (bucket === undefined) return null;

  const name = monthLabel(month);
  const rows = [...bucket.byCategory]
    .filter(([, amount]) => amount > 0)
    .sort(([idA, a], [idB, b]) => b - a || (idA < idB ? -1 : idA > idB ? 1 : 0));

  return (
    <Sheet
      title={bucket.status === 'running' ? `${name}${es.runningSuffix}` : name}
      onClose={onClose}
      variant="bottom"
      footer={
        <button
          type="button"
          aria-label={es.seeExpensesOf(name)}
          onClick={() => onSeeExpenses(month)}
          className="min-h-11 w-full cursor-pointer rounded bg-accent px-4 font-semibold text-on-accent motion-safe:transition-colors enabled:hover:bg-gray-700 enabled:active:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {es.seeExpenses}
        </button>
      }
    >
      <p className="text-2xl font-semibold tabular-nums">{formatEur(bucket.totalMinor)}</p>
      <p className="text-sm text-gray-600">{es.statCount(bucket.count)}</p>
      <ul className="mt-3 space-y-2">
        {rows.map(([categoryId, amount]) => {
          const category =
            categoryId === UNCATEGORIZED_ID ? null : categoryById(categoryId, custom);
          return (
            <li key={categoryId} className="flex items-center gap-3">
              <span
                aria-hidden="true"
                data-cat={category?.color}
                className={`size-3 shrink-0 rounded-sm ${category === null ? 'bg-gray-100' : 'bg-(--cat-chart)'}`}
                style={category === null ? HATCH_STYLE : undefined}
              />
              <span className="min-w-0 flex-1 truncate">{category?.label ?? es.uncategorized}</span>
              <span className="w-12 shrink-0 text-right text-sm text-gray-600 tabular-nums">
                {formatShare(share(amount, bucket.totalMinor))}
              </span>
              <span className="shrink-0 tabular-nums">{formatEur(amount)}</span>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
