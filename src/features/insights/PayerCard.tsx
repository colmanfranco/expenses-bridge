import { Bar, BarChart, CartesianGrid, Pie, PieChart, Sector, XAxis, YAxis } from 'recharts';
import { formatAxisEur, formatEur, formatShare, monthLabel } from '../../domain/format.ts';
import { type MonthBucket, share } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';
import { fadeOpacity, monthTickFormatter, TICK } from './chartParts.tsx';

// The first two members of the tricount get two fixed app colours (D-19); any further member and the
// unknown payer '—' are neutral gray. The class names are literals picked by member index, never
// built from data (T-03-02), so a name never reaches a class, a key or a style.
const SWATCH_CLASSES = ['bg-payer-0', 'bg-payer-1'] as const;
const FILL_CLASSES = ['fill-payer-0', 'fill-payer-1'] as const;

function payerIndex(name: string, memberNames: readonly string[]): 0 | 1 | null {
  const index = memberNames.indexOf(name);
  return index === 0 || index === 1 ? index : null;
}

const swatchClass = (index: 0 | 1 | null) =>
  index === null ? 'bg-gray-500' : SWATCH_CLASSES[index];
const fillClass = (index: 0 | 1 | null) => (index === null ? 'fill-gray-500' : FILL_CLASSES[index]);

type Segment = { x?: number; y?: number; width?: number; height?: number };

// One <rect> per payer per month. A zero-height bar draws nothing. `payer` is the position of the
// payer in the totals (the chart's p0, p1 key); `fill` is its literal class.
function PayerRect({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  fill,
  payer,
  month,
  opacity,
}: Segment & {
  fill: string;
  payer: number;
  month: string;
  opacity: number;
}) {
  if (height <= 0) return null;
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      opacity={opacity}
      data-payer={payer}
      data-payer-month={month}
      className={fill}
    />
  );
}

// Pagado por (INS-03, D-12, D-19, D-20): a small pie with one legend row per payer (share and amount,
// largest first), then a small grouped chart of what each paid per month (same axes, zero months and
// fade as the monthly chart). Payer colours follow the member, not the amount order. Chart data keys
// are indexes (p0, p1, ...) so a name never becomes a dataKey (T-03-12). The payer totals add up to
// the filtered Total (D-08), so the share needs no extra prop. Names are untrusted text and only ever
// render as React text nodes. Rows are not interactive.
export function PayerCard({
  payers,
  months,
  memberNames,
}: {
  payers: readonly { payerName: string; totalMinor: number }[];
  months: readonly MonthBucket[];
  memberNames: readonly string[];
}) {
  const grandTotal = payers.reduce((sum, { totalMinor }) => sum + totalMinor, 0);
  const colours = payers.map(({ payerName }) => payerIndex(payerName, memberNames));
  return (
    <section className="rounded-lg border border-gray-300 bg-surface p-4">
      <h2 className="text-lg leading-tight font-semibold">{es.payerTitle}</h2>
      <div className="mt-3 flex items-center gap-4">
        <div aria-hidden="true" className="size-28 shrink-0">
          <PieChart width={112} height={112} accessibilityLayer={false}>
            <Pie
              data={payers.map(({ totalMinor }) => ({ value: totalMinor }))}
              dataKey="value"
              cx="50%"
              cy="50%"
              innerRadius={0}
              outerRadius={54}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
              shape={(props) => (
                <Sector
                  {...props}
                  data-payer={props.index}
                  className={`${fillClass(colours[props.index] ?? null)} stroke-surface`}
                  strokeWidth={1}
                />
              )}
            />
          </PieChart>
        </div>
        <ul className="min-w-0 flex-1 space-y-2">
          {payers.map(({ payerName, totalMinor }, index) => (
            <li key={payerName} className="flex min-h-7 items-center gap-2">
              <span
                aria-hidden="true"
                data-swatch
                className={`size-3 shrink-0 rounded-sm ${swatchClass(colours[index] ?? null)}`}
              />
              <span className="min-w-0 flex-1 truncate font-semibold">{payerName}</span>
              <span className="shrink-0 text-sm text-gray-600 tabular-nums">
                {es.payerShare(formatShare(share(totalMinor, grandTotal)), formatEur(totalMinor))}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {months.length > 0 && (
        <>
          <h3 className="mt-4 font-semibold">{es.byMonth}</h3>
          <div
            role="img"
            aria-label={es.payerChartLabel(
              payers.map(({ payerName }) => payerName),
              monthLabel(months[0]?.month ?? ''),
              monthLabel(months.at(-1)?.month ?? ''),
            )}
            className="mt-2 h-40"
          >
            <BarChart
              responsive
              width="100%"
              height={160}
              data={months.map((bucket) => {
                const point: Record<string, string | number> = { month: bucket.month };
                payers.forEach(({ payerName }, index) => {
                  point[`p${index}`] = bucket.byPayer.get(payerName) ?? 0;
                });
                return point;
              })}
              accessibilityLayer={false}
            >
              <CartesianGrid vertical={false} stroke="var(--color-gray-200)" />
              <XAxis
                dataKey="month"
                tickFormatter={monthTickFormatter}
                tick={TICK}
                tickLine={false}
              />
              <YAxis
                width={64}
                domain={[0, 'auto']}
                tickFormatter={(value: number) => formatAxisEur(value)}
                tick={TICK}
              />
              {payers.map(({ payerName }, index) => (
                <Bar
                  key={payerName}
                  dataKey={`p${index}`}
                  maxBarSize={24}
                  isAnimationActive={false}
                  shape={(props) => (
                    <PayerRect
                      {...props}
                      fill={fillClass(colours[index] ?? null)}
                      payer={index}
                      month={months[props.index]?.month ?? ''}
                      opacity={fadeOpacity(months[props.index]?.status)}
                    />
                  )}
                />
              ))}
            </BarChart>
          </div>
        </>
      )}
    </section>
  );
}
