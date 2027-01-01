import { useId, useState } from 'react';
import { Pie, PieChart, Sector } from 'recharts';
import { type Category, categoryById, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import { formatEur, formatShare, monthLabel, monthName } from '../../domain/format.ts';
import { type MonthBucket, share } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';
import { ChevronLeftIcon, ChevronRightIcon } from '../../ui/icons.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { HatchPattern, sentence } from './chartParts.tsx';

const STEP_BUTTON =
  'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded motion-safe:transition-colors enabled:hover:bg-gray-100 enabled:active:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

// Sin categoría is never a solid grey (D-17): the same 45-degree hatch as the other charts, a module
// constant so no data reaches a style string.
const HATCH_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(45deg, var(--color-gray-500) 0 2px, transparent 2px 6px)',
};

// The pie of one month (D-17, D-24, D-26): a fixed 160 px square, one slice per list row in the same
// order (largest first), in the category palette; Sin categoría and a category that no longer
// resolves are hatched, never solid grey. Rows use index keys only, no id or label reaches a key or
// a class. Fill and stroke classes are literals. The pie is decorative: the list below it is the
// keyboard and screen-reader path.
function MonthPie({
  rows,
  total,
  custom,
}: {
  rows: readonly (readonly [string, number])[];
  total: number;
  custom: readonly Category[];
}) {
  const hatchId = useId();
  // The slice whose readout shows. The parent keys this component by month, so stepping resets it.
  const [active, setActive] = useState<number | null>(null);
  const activeRow = active === null ? undefined : rows[active];
  const activeCategory =
    activeRow === undefined || activeRow[0] === UNCATEGORIZED_ID
      ? null
      : categoryById(activeRow[0], custom);
  return (
    <div className="mt-3">
      <div aria-hidden="true" className="mx-auto size-40">
        <PieChart width={160} height={160} accessibilityLayer={false}>
          <HatchPattern id={hatchId} stripeClassName="stroke-gray-500" />
          <Pie
            data={rows.map(([, amount]) => ({ value: amount }))}
            dataKey="value"
            cx="50%"
            cy="50%"
            innerRadius={0}
            outerRadius={76}
            startAngle={90}
            endAngle={-270}
            isAnimationActive={false}
            shape={(props) => {
              const [categoryId] = rows[props.index] ?? [UNCATEGORIZED_ID];
              const category =
                categoryId === UNCATEGORIZED_ID ? null : categoryById(categoryId, custom);
              const isActive = props.index === active;
              // The shape's own index, never a chart-level one, which goes stale on touch. The pie
              // is aria-hidden and the list below is the keyboard path, so the handlers add no
              // keyboard access of their own.
              return (
                <Sector
                  {...props}
                  data-slice={props.index}
                  data-cat={category?.color}
                  fill={category === null ? `url(#${hatchId})` : undefined}
                  className={`${category === null ? '' : 'fill-(--cat-chart) '}${isActive ? 'stroke-gray-900' : 'stroke-surface'}`}
                  strokeWidth={isActive ? 2 : 1}
                  onClick={() => setActive(props.index)}
                  onMouseEnter={() => setActive(props.index)}
                />
              );
            }}
          />
        </PieChart>
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-center text-sm">
        {activeRow === undefined ? (
          <span className="text-gray-600">{es.pieHint}</span>
        ) : (
          es.sliceReadout(
            activeCategory?.label ?? es.uncategorized,
            formatEur(activeRow[1]),
            formatShare(share(activeRow[1], total)),
          )
        )}
      </p>
    </div>
  );
}

// The breakdown of one month (D-10, INS-01): its total, its expense count and one row per category
// with spending, largest first. The rows are read-only. 'Ver gastos' hands the month back to the
// caller, which closes the sheet and opens Gastos for it (INS-09). Labels are text nodes; a category
// that no longer resolves reads as Sin categoría, like the category list.
export function MonthSheet({
  months,
  month,
  custom,
  onStep,
  onSeeExpenses,
  onClose,
}: {
  months: readonly MonthBucket[];
  month: string;
  custom: readonly Category[];
  onStep(month: string): void;
  onSeeExpenses(month: string): void;
  onClose(): void;
}) {
  const index = months.findIndex((candidate) => candidate.month === month);
  const bucket = months[index];
  if (bucket === undefined) return null;
  const before = months[index - 1];
  const after = months[index + 1];

  const name = monthLabel(month);
  const rows = [...bucket.byCategory]
    .filter(([, amount]) => amount > 0)
    .sort(([idA, a], [idB, b]) => b - a || (idA < idB ? -1 : idA > idB ? 1 : 0));

  const note =
    bucket.status === 'running'
      ? sentence(es.monthRunning(monthName(month)))
      : bucket.status === 'cut'
        ? sentence(es.monthCut(monthName(month)))
        : null;

  return (
    <Sheet
      title={bucket.status === 'running' ? `${name}${es.runningSuffix}` : name}
      onClose={onClose}
      variant="bottom"
      footer={
        <button
          type="button"
          aria-label={es.seeExpensesOf(name)}
          disabled={bucket.totalMinor <= 0}
          onClick={() => onSeeExpenses(month)}
          className="min-h-11 w-full cursor-pointer rounded bg-accent px-4 font-semibold text-on-accent motion-safe:transition-colors enabled:hover:bg-gray-700 enabled:active:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {es.seeExpenses}
        </button>
      }
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={es.prevMonth}
          disabled={before === undefined}
          onClick={() => before !== undefined && onStep(before.month)}
          className={STEP_BUTTON}
        >
          <ChevronLeftIcon />
        </button>
        <div className="text-center">
          <p className="text-2xl font-semibold tabular-nums">{formatEur(bucket.totalMinor)}</p>
          <p className="text-sm text-gray-600">{es.statCount(bucket.count)}</p>
        </div>
        <button
          type="button"
          aria-label={es.nextMonth}
          disabled={after === undefined}
          onClick={() => after !== undefined && onStep(after.month)}
          className={STEP_BUTTON}
        >
          <ChevronRightIcon />
        </button>
      </div>
      {note !== null && <p className="mt-2 text-sm text-gray-600">{note}</p>}
      {rows.length === 0 && <p className="mt-3 text-sm text-gray-600">{es.monthEmpty}</p>}
      {rows.length > 0 && (
        <MonthPie key={month} rows={rows} total={bucket.totalMinor} custom={custom} />
      )}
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
