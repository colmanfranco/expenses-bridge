import { Bar, BarChart, CartesianGrid, Pie, PieChart, Sector, XAxis, YAxis } from 'recharts';
import { formatAxisEur, formatEur, formatShare, shortMonth } from '../../domain/format.ts';
import { type MonthBucket, share, yearSlots } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';
import { fadeOpacity, TICK } from './chartParts.tsx';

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

// A month band in the 336 px chart leaves about 22 px for its grouped bars. Two payers keep the
// original 10 px bars with a 2 px gap (2 * 10 + 2 = 22). More payers shrink the bars so a cluster
// never spills into the neighbouring month (WR-02); from seven payers the 2 px gaps alone would eat
// the band, so the gap drops to 0 and the bars share the band equally (WR-05). The bar size has no
// minimum, so the cluster is always exactly as tall as the band or shorter.
const CLUSTER_HEIGHT = 22;
const barGap = (count: number) => (count > 6 ? 0 : 2);
const payerBarSize = (count: number) =>
  Math.min(10, (CLUSTER_HEIGHT - barGap(count) * (count - 1)) / count);

type Segment = { x?: number; y?: number; width?: number; height?: number };

// One <rect> per payer per month. A zero-width bar draws nothing. `payer` is the position of the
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
  if (width <= 0) return null;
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
// largest first), then a horizontal grouped chart of what each paid per month of the year chosen in
// Gasto por mes (Ene at the top, zero months and fade as the monthly chart, D-21). Payer colours
// follow the member, not the amount order. Chart data keys are indexes (p0, p1, ...) so a name never
// becomes a dataKey (T-03-12). The payer totals add up to the filtered Total (D-08), so the share
// needs no extra prop. Names are untrusted text and only ever render as React text nodes. Rows are
// not interactive.
export function PayerCard({
  payers,
  months,
  memberNames,
  year,
  today,
}: {
  payers: readonly { payerName: string; totalMinor: number }[];
  months: readonly MonthBucket[];
  memberNames: readonly string[];
  year: number;
  today: string;
}) {
  const grandTotal = payers.reduce((sum, { totalMinor }) => sum + totalMinor, 0);
  const colours = payers.map(({ payerName }) => payerIndex(payerName, memberNames));
  const current = today.slice(0, 7);
  const slots = yearSlots(months, year);
  // Index keys per payer (T-03-12): a name never becomes a dataKey.
  const rows = slots.map((slot) => {
    const row: Record<string, string | number> = { label: shortMonth(slot.month, false) };
    payers.forEach(({ payerName }, index) => {
      row[`p${index}`] = slot.bucket?.byPayer.get(payerName) ?? 0;
    });
    return row;
  });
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
      {payers.length > 0 && (
        <>
          <h3 className="mt-4 font-semibold">{es.byMonth}</h3>
          <div
            role="img"
            aria-label={es.payerChartLabel(
              payers.map(({ payerName }) => payerName),
              year,
            )}
            className="mt-2 h-84"
          >
            <BarChart
              layout="vertical"
              responsive
              width="100%"
              height={336}
              data={rows}
              accessibilityLayer={false}
              barGap={barGap(payers.length)}
              margin={{ top: 0, right: 16, bottom: 0, left: 0 }}
            >
              <CartesianGrid horizontal={false} stroke="var(--color-gray-200)" />
              <XAxis
                type="number"
                domain={[0, 'auto']}
                tickFormatter={(value: number) => formatAxisEur(value)}
                tick={TICK}
                tickCount={3}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={48}
                interval={0}
                tick={TICK}
                tickLine={false}
                axisLine={false}
              />
              {payers.map(({ payerName }, index) => (
                <Bar
                  key={payerName}
                  dataKey={`p${index}`}
                  barSize={payerBarSize(payers.length)}
                  isAnimationActive={false}
                  shape={(props) => {
                    const slot = slots[props.index];
                    return (
                      <PayerRect
                        {...props}
                        fill={fillClass(colours[index] ?? null)}
                        payer={index}
                        month={slot?.month ?? ''}
                        opacity={
                          slot === undefined
                            ? 1
                            : fadeOpacity(
                                slot.month === current
                                  ? 'running'
                                  : (slot.bucket?.status ?? 'full'),
                              )
                        }
                      />
                    );
                  }}
                />
              ))}
            </BarChart>
          </div>
        </>
      )}
    </section>
  );
}
