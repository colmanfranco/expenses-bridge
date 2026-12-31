import { type Category, categoryById, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import { formatEur, formatShare } from '../../domain/format.ts';
import { share } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';
import { ChevronRightIcon } from '../../ui/icons.tsx';

// Sin categoría is never a solid grey (D-17): the same 45-degree hatch as the other charts, a module
// constant so no data reaches a style string.
const HATCH_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(45deg, var(--color-gray-500) 0 2px, transparent 2px 6px)',
};

// Gasto por categoría: one full-width button per category of the counted rows, largest first, with
// its amount, its share of the filtered Total and a bar sized against the largest category. A tap
// drills into Gastos (INS-09). The label is a text node; Sin categoría uses its fixed copy, and a
// category that no longer resolves falls back to it too (hatched as well). No class name is built
// from data, and a bar width is a number computed from integer cents.
export function CategoryList({
  totals,
  custom,
  onPick,
}: {
  totals: readonly { categoryId: string; totalMinor: number }[];
  custom: readonly Category[];
  onPick(categoryId: string): void;
}) {
  // The category totals add up to the filtered Total (D-08), so the share needs no extra prop.
  const grandTotal = totals.reduce((sum, { totalMinor }) => sum + totalMinor, 0);
  const largest = totals[0]?.totalMinor ?? 0;
  return (
    <section className="rounded-lg border border-gray-300 bg-surface p-4">
      <h2 className="text-lg leading-tight font-semibold">{es.categoryTitle}</h2>
      <ul className="mt-2">
        {totals.map(({ categoryId, totalMinor }) => {
          const category =
            categoryId === UNCATEGORIZED_ID ? null : categoryById(categoryId, custom);
          const label = category?.label ?? es.uncategorized;
          const amount = formatEur(totalMinor);
          const shareText = formatShare(share(totalMinor, grandTotal));
          return (
            <li key={categoryId}>
              <button
                type="button"
                aria-label={es.categoryRowLabel(label, amount, shareText)}
                onClick={() => onPick(categoryId)}
                className="-mx-2 flex min-h-11 w-full cursor-pointer flex-col gap-1.5 rounded px-2 py-2 text-left motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span className="flex w-full items-center gap-3">
                  <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
                  <span className="shrink-0 tabular-nums">{amount}</span>
                  <span className="w-12 shrink-0 text-right text-sm text-gray-600 tabular-nums">
                    {shareText}
                  </span>
                  <ChevronRightIcon />
                </span>
                <span className="h-2 w-full rounded-full bg-gray-100">
                  <span
                    data-bar
                    data-cat={category?.color}
                    className={`block h-2 rounded-full ${category === null ? 'bg-gray-100' : 'bg-(--cat-chart)'}`}
                    style={{
                      ...(category === null ? HATCH_STYLE : null),
                      width:
                        totalMinor > 0 && largest > 0 ? `${(totalMinor / largest) * 100}%` : '0',
                      minWidth: totalMinor > 0 ? '2px' : undefined,
                    }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
