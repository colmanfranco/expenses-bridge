import { useId, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Tooltip, usePlotArea, XAxis, YAxis } from 'recharts';
import { type Category, categoryById, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import { formatAxisEur, formatEur, monthLabel, monthName } from '../../domain/format.ts';
import type { MonthBucket } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';
import { fadeOpacity, HatchPattern, monthTickFormatter, sentence, TICK } from './chartParts.tsx';
import { MonthSheet } from './MonthSheet.tsx';

type Segment = { x?: number; y?: number; width?: number; height?: number };

// One <rect> per datum. A zero-height segment draws nothing, so no stray separator line shows. The
// fill comes from --cat-chart on the element that carries data-cat (the closed PaletteId union);
// class names are literals, never assembled from data (T-03-02). A null color is Sin categoría: it
// takes the hatch pattern and never a solid grey (D-17). `month` is a 'YYYY-MM' key from the axis.
function SegmentRect({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  color,
  month,
  opacity,
  hatchId,
}: Segment & {
  color: Category['color'] | null;
  month: string;
  opacity: number;
  hatchId: string;
}) {
  if (height <= 0) return null;
  return color === null ? (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      fill={`url(#${hatchId})`}
      className="stroke-surface"
      strokeWidth={1}
      opacity={opacity}
      data-month={month}
    />
  ) : (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      data-cat={color}
      data-month={month}
      className="fill-(--cat-chart) stroke-surface"
      strokeWidth={1}
      opacity={opacity}
    />
  );
}

// One transparent rect per month over the plot area, each carrying its own month in its click
// handler. A tap picks the nearest column by position and never reads the chart-level click index,
// which goes stale on touch (RESEARCH Pitfall 1). Keyboard and screen-reader users pick a month in
// the select instead, so the rects are not focusable.
function MonthHits({
  months,
  onPick,
}: {
  months: readonly MonthBucket[];
  onPick(month: string): void;
}) {
  const area = usePlotArea();
  if (area === undefined || months.length === 0) return null;
  const band = area.width / months.length;
  return (
    <g>
      {months.map((bucket, index) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: the month select is the accessible path to the same sheet.
        <rect
          key={bucket.month}
          x={area.x + index * band}
          y={area.y}
          width={band}
          height={area.height}
          className="cursor-pointer fill-transparent active:fill-gray-500/20"
          onClick={() => onPick(bucket.month)}
        />
      ))}
    </g>
  );
}

// Sin categoría is never a solid grey (D-17): the same 45-degree hatch as the other charts, a module
// constant so no data reaches a style string.
const HATCH_STYLE = {
  backgroundImage:
    'repeating-linear-gradient(45deg, var(--color-gray-500) 0 2px, transparent 2px 6px)',
};

// A legend chip shows at most this many characters of a label; the full name stays in aria-label.
const CHIP_LABEL_MAX = 16;

// Cut by code point, so an emoji at the cut is never split in half.
function chipText(label: string): string {
  const chars = Array.from(label);
  return chars.length > CHIP_LABEL_MAX ? `${chars.slice(0, CHIP_LABEL_MAX).join('')}…` : label;
}

// The hover tooltip: «{mes} · {importe}», plus « · en curso» for the running month. It repeats what
// the month sheet and the select already give, so it is a pointer convenience only. `label` is the
// month key of the hovered column.
export function MonthTooltip({
  active,
  label,
  months,
}: {
  active?: boolean;
  label?: string | number;
  months: readonly MonthBucket[];
}) {
  const bucket = months.find((candidate) => candidate.month === label);
  if (!active || bucket === undefined) return null;
  return (
    <div className="rounded-lg border border-gray-300 bg-surface p-3 text-sm">
      {monthLabel(bucket.month)} · {formatEur(bucket.totalMinor)}
      {bucket.status === 'running' && es.tooltipRunning}
    </div>
  );
}

// Gasto por mes (INS-01): stacked bars, one segment per category, largest category at the bottom.
// `order` is the category stack order from categoryTotals; chart data keys are indexes (c0, c1, ...)
// so no category id, label or name ever becomes a dataKey (T-03-01). The chart frame needs at least
// one month.
export function MonthlyCard({
  months,
  order,
  custom,
  onMonthDrill,
}: {
  months: readonly MonthBucket[];
  order: readonly { categoryId: string; totalMinor: number }[];
  custom: readonly Category[];
  onMonthDrill(month: string): void;
}) {
  // Two cards on one page must not share a pattern id.
  const hatchId = useId();
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  // Categories the legend hides from the bars (D-08: the bars only; every figure stays the same).
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  if (months.length === 0) return null;

  const data = months.map((bucket) => {
    const point: Record<string, string | number> = { month: bucket.month };
    order.forEach(({ categoryId }, index) => {
      point[`c${index}`] = bucket.byCategory.get(categoryId) ?? 0;
    });
    return point;
  });
  const first = months[0]?.month ?? '';
  const last = months.at(-1)?.month ?? '';
  const hiddenCount = order.filter(({ categoryId }) => hidden.has(categoryId)).length;
  const total = months.reduce((sum, bucket) => sum + bucket.totalMinor, 0);

  // One sentence per incomplete month in axis order, then the note on the average and the median.
  const caption = months.flatMap((bucket) =>
    bucket.status === 'running'
      ? [sentence(es.monthRunning(monthName(bucket.month)))]
      : bucket.status === 'cut'
        ? [sentence(es.monthCut(monthName(bucket.month)))]
        : [],
  );

  return (
    <section className="rounded-lg border border-gray-300 bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold leading-tight">{es.monthlyTitle}</h2>
        <select
          aria-label={es.monthPick}
          value=""
          onChange={(event) => {
            if (event.target.value !== '') setOpenMonth(event.target.value);
          }}
          className="min-h-11 min-w-0 max-w-[55%] cursor-pointer truncate rounded border border-gray-500 bg-surface px-3 text-base hover:border-gray-900"
        >
          <option value="">{es.monthPickPrompt}</option>
          {[...months].reverse().map((bucket) => (
            <option key={bucket.month} value={bucket.month}>
              {monthLabel(bucket.month)}
            </option>
          ))}
        </select>
      </div>
      <div
        role="img"
        aria-label={es.monthlyChartLabel(
          months.length,
          monthLabel(first),
          monthLabel(last),
          formatEur(total),
        )}
        className="mt-3 h-60"
      >
        <BarChart responsive width="100%" height={240} data={data} accessibilityLayer={false}>
          <HatchPattern id={hatchId} stripeClassName="stroke-gray-500" />
          <CartesianGrid vertical={false} stroke="var(--color-gray-200)" />
          <XAxis dataKey="month" tickFormatter={monthTickFormatter} tick={TICK} tickLine={false} />
          <YAxis
            width={64}
            domain={[0, 'auto']}
            tickFormatter={(value: number) => formatAxisEur(value)}
            tick={TICK}
          />
          {order.map(({ categoryId }, index) => {
            if (hidden.has(categoryId)) return null;
            const category = categoryById(categoryId, custom);
            return (
              <Bar
                key={categoryId}
                dataKey={`c${index}`}
                stackId="m"
                maxBarSize={48}
                isAnimationActive={false}
                shape={(props) => {
                  const bucket = months[props.index];
                  return (
                    <SegmentRect
                      {...props}
                      color={categoryId === UNCATEGORIZED_ID ? null : (category?.color ?? null)}
                      month={bucket?.month ?? ''}
                      opacity={fadeOpacity(bucket?.status)}
                      hatchId={hatchId}
                    />
                  );
                }}
              />
            );
          })}
          <Tooltip
            isAnimationActive={false}
            cursor={{ fill: 'var(--color-gray-100)' }}
            content={(props) => (
              <MonthTooltip active={props.active} label={props.label} months={months} />
            )}
          />
          <MonthHits months={months} onPick={setOpenMonth} />
        </BarChart>
      </div>
      <fieldset
        aria-label={es.legendLabel}
        className="mt-3 flex min-w-0 flex-wrap gap-x-2 gap-y-4 border-0 p-0"
      >
        {order.map(({ categoryId }) => {
          const category =
            categoryId === UNCATEGORIZED_ID ? null : categoryById(categoryId, custom);
          const label = category?.label ?? es.uncategorized;
          const off = hidden.has(categoryId);
          return (
            <button
              key={categoryId}
              type="button"
              aria-pressed={!off}
              aria-label={label}
              onClick={() =>
                setHidden((current) => {
                  const next = new Set(current);
                  if (!next.delete(categoryId)) next.add(categoryId);
                  return next;
                })
              }
              className="-my-2 cursor-pointer py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="inline-flex h-7 items-center gap-1 rounded-full px-2 motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200">
                <span
                  aria-hidden="true"
                  data-cat={category?.color}
                  className={`size-3 rounded-sm ${
                    off
                      ? category === null
                        ? 'border-2 border-gray-500'
                        : 'border-2 border-(--cat-chart)'
                      : category === null
                        ? 'bg-gray-100'
                        : 'bg-(--cat-chart)'
                  }`}
                  style={!off && category === null ? HATCH_STYLE : undefined}
                />
                <span
                  className={`text-sm font-semibold ${off ? 'text-gray-600 line-through' : ''}`}
                >
                  {chipText(label)}
                </span>
              </span>
            </button>
          );
        })}
      </fieldset>
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setHidden(new Set())}
          className="-mx-2 mt-2 min-h-11 cursor-pointer rounded px-2 text-sm font-semibold underline motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {es.hiddenCategories(hiddenCount)} · {es.showAll}
        </button>
      )}
      {caption.length > 0 && (
        <p className="mt-3 text-sm text-gray-600">{[...caption, es.fadedMonthsNote].join(' ')}</p>
      )}
      {openMonth !== null && (
        <MonthSheet
          months={months}
          month={openMonth}
          custom={custom}
          onStep={setOpenMonth}
          onSeeExpenses={(month) => {
            setOpenMonth(null);
            onMonthDrill(month);
          }}
          onClose={() => setOpenMonth(null)}
        />
      )}
    </section>
  );
}
