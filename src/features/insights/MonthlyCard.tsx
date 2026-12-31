import { useId } from 'react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { type Category, categoryById, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import {
  formatAxisEur,
  formatEur,
  monthLabel,
  monthName,
  shortMonth,
} from '../../domain/format.ts';
import type { MonthBucket } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';

type Segment = { x?: number; y?: number; width?: number; height?: number };

// A month that is running or cut by the Desde / Hasta bounds is drawn faded (D-14).
const FADED_OPACITY = 0.45;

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

// The month name opens a sentence, so its first letter is upper case.
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// Gasto por mes (INS-01): stacked bars, one segment per category, largest category at the bottom.
// `order` is the category stack order from categoryTotals; chart data keys are indexes (c0, c1, ...)
// so no category id, label or name ever becomes a dataKey (T-03-01). The chart frame needs at least
// one month.
export function MonthlyCard({
  months,
  order,
  custom,
}: {
  months: readonly MonthBucket[];
  order: readonly { categoryId: string; totalMinor: number }[];
  custom: readonly Category[];
}) {
  // Two cards on one page must not share a pattern id.
  const hatchId = useId();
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
      <h2 className="text-lg font-semibold leading-tight">{es.monthlyTitle}</h2>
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
          <defs>
            <pattern
              id={hatchId}
              width={6}
              height={6}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width={6} height={6} className="fill-gray-100" />
              <line x1={0} y1={0} x2={0} y2={6} strokeWidth={2} className="stroke-gray-500" />
            </pattern>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--color-gray-200)" />
          <XAxis
            dataKey="month"
            tickFormatter={(month: string, index: number) =>
              shortMonth(month, index === 0 || month.endsWith('-01'))
            }
            tick={{ className: 'text-sm', fill: 'var(--color-gray-600)' }}
            tickLine={false}
          />
          <YAxis
            width={64}
            domain={[0, 'auto']}
            tickFormatter={(value: number) => formatAxisEur(value)}
            tick={{ className: 'text-sm', fill: 'var(--color-gray-600)' }}
          />
          {order.map(({ categoryId }, index) => {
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
                      opacity={bucket?.status === 'full' ? 1 : FADED_OPACITY}
                      hatchId={hatchId}
                    />
                  );
                }}
              />
            );
          })}
        </BarChart>
      </div>
      {caption.length > 0 && (
        <p className="mt-3 text-sm text-gray-600">{[...caption, es.fadedMonthsNote].join(' ')}</p>
      )}
    </section>
  );
}
