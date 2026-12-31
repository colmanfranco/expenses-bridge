import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { type Category, categoryById, UNCATEGORIZED_ID } from '../../domain/categories.ts';
import { formatEur, monthLabel } from '../../domain/format.ts';
import type { MonthBucket } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';

type Segment = { x?: number; y?: number; width?: number; height?: number };

// One <rect> per datum. A zero-height segment draws nothing, so no stray separator line shows. The
// fill comes from --cat-chart on the element that carries data-cat (the closed PaletteId union);
// class names are literals, never assembled from data (T-03-02).
function SegmentRect({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  color,
}: Segment & { color: Category['color'] | null }) {
  if (height <= 0) return null;
  return color === null ? (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      className="fill-gray-100 stroke-surface"
      strokeWidth={1}
    />
  ) : (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      data-cat={color}
      className="fill-(--cat-chart) stroke-surface"
      strokeWidth={1}
    />
  );
}

// Gasto por mes (INS-01): stacked bars, one segment per category, largest category at the bottom.
// `order` is the category stack order from categoryTotals; chart data keys are indexes (c0, c1, ...)
// so no category id, label or name ever becomes a dataKey (T-03-01).
export function MonthlyCard({
  months,
  order,
  custom,
}: {
  months: readonly MonthBucket[];
  order: readonly { categoryId: string; totalMinor: number }[];
  custom: readonly Category[];
}) {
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
          <CartesianGrid vertical={false} stroke="var(--color-gray-200)" />
          <XAxis
            dataKey="month"
            tick={{ className: 'text-sm', fill: 'var(--color-gray-600)' }}
            tickLine={false}
          />
          <YAxis
            width={64}
            domain={[0, 'auto']}
            tick={{ className: 'text-sm', fill: 'var(--color-gray-600)' }}
          />
          {order.map(({ categoryId }, index) => {
            const category = categoryById(categoryId, custom);
            return (
              <Bar
                key={categoryId}
                dataKey={`c${index}`}
                stackId="m"
                isAnimationActive={false}
                shape={(props) => (
                  <SegmentRect
                    {...props}
                    color={categoryId === UNCATEGORIZED_ID ? null : (category?.color ?? null)}
                  />
                )}
              />
            );
          })}
        </BarChart>
      </div>
    </section>
  );
}
