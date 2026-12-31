import { useId } from 'react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { formatAxisEur, formatEur, formatShare, monthLabel } from '../../domain/format.ts';
import { type MonthBucket, share } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';
import { fadeOpacity, HatchPattern, monthTickFormatter, TICK } from './chartParts.tsx';

// Payers are never colors (they cannot clash with the category palette): ink and gray, solid or
// hatched, by position, then the four repeat (UI-SPEC Chart colors: Payers). The hatch is a module
// constant, so no data reaches a style string or a class name.
const hatch = (ink: string) => ({
  backgroundImage: `repeating-linear-gradient(45deg, ${ink} 0 2px, transparent 2px 6px)`,
});
const PAYER_STYLES = [
  { className: 'bg-gray-900', style: undefined },
  { className: 'bg-gray-100', style: hatch('var(--color-gray-900)') },
  { className: 'bg-gray-500', style: undefined },
  { className: 'bg-gray-100', style: hatch('var(--color-gray-500)') },
] as const;

const payerStyle = (index: number) => PAYER_STYLES[index % PAYER_STYLES.length] ?? PAYER_STYLES[0];

type Segment = { x?: number; y?: number; width?: number; height?: number };

// One <rect> per payer per month. A zero-height bar draws nothing. `style` is the position of the
// payer in the styles above (0 solid ink, 1 hatched ink, 2 solid gray, 3 hatched gray); the class
// names are literals and the fills point at patterns whose ids come from useId().
function PayerRect({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  style,
  payer,
  month,
  opacity,
  inkHatchId,
  grayHatchId,
}: Segment & {
  style: number;
  payer: number;
  month: string;
  opacity: number;
  inkHatchId: string;
  grayHatchId: string;
}) {
  if (height <= 0) return null;
  const common = { x, y, width, height, opacity, 'data-payer': payer, 'data-payer-month': month };
  switch (style) {
    case 0:
      return <rect {...common} className="fill-gray-900" />;
    case 1:
      return <rect {...common} fill={`url(#${inkHatchId})`} />;
    case 2:
      return <rect {...common} className="fill-gray-500" />;
    default:
      return <rect {...common} fill={`url(#${grayHatchId})`} />;
  }
}

// Pagado por (INS-03, D-12): a split bar and one row per payer with its share and amount, largest
// first, then a small grouped chart of what each paid per month (same axes, zero months and fade as
// the monthly chart; the rows are its legend). Chart data keys are indexes (p0, p1, ...) so a name
// never becomes a dataKey (T-03-12). The payer totals add up to the filtered Total (D-08), so the share needs no extra prop.
// Names are untrusted text and only ever render as React text nodes. Rows are not interactive.
export function PayerCard({
  payers,
  months,
}: {
  payers: readonly { payerName: string; totalMinor: number }[];
  months: readonly MonthBucket[];
}) {
  // The monthly card has its own pattern; two charts on one page must not share an id.
  const baseId = useId();
  const inkHatchId = `${baseId}-ink`;
  const grayHatchId = `${baseId}-gray`;
  const grandTotal = payers.reduce((sum, { totalMinor }) => sum + totalMinor, 0);
  return (
    <section className="rounded-lg border border-gray-300 bg-surface p-4">
      <h2 className="text-lg leading-tight font-semibold">{es.payerTitle}</h2>
      <div
        aria-hidden="true"
        className="mt-3 flex h-4 w-full divide-x divide-surface overflow-hidden rounded-full bg-gray-100"
      >
        {payers.map(({ payerName, totalMinor }, index) => {
          const part = share(totalMinor, grandTotal);
          const { className, style } = payerStyle(index);
          return (
            <span
              key={payerName}
              data-split
              className={`h-full ${className}`}
              style={{ ...style, width: `${(part ?? 0) * 100}%` }}
            />
          );
        })}
      </div>
      <ul className="mt-3 space-y-2">
        {payers.map(({ payerName, totalMinor }, index) => {
          const { className, style } = payerStyle(index);
          return (
            <li key={payerName} className="flex min-h-7 items-center gap-2">
              <span
                aria-hidden="true"
                data-swatch
                className={`size-3 shrink-0 rounded-sm ${className}`}
                style={style}
              />
              <span className="min-w-0 flex-1 truncate font-semibold">{payerName}</span>
              <span className="shrink-0 text-sm text-gray-600 tabular-nums">
                {es.payerShare(formatShare(share(totalMinor, grandTotal)), formatEur(totalMinor))}
              </span>
            </li>
          );
        })}
      </ul>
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
              <HatchPattern id={inkHatchId} stripeClassName="stroke-gray-900" />
              <HatchPattern id={grayHatchId} stripeClassName="stroke-gray-500" />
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
                      style={index % PAYER_STYLES.length}
                      payer={index}
                      month={months[props.index]?.month ?? ''}
                      opacity={fadeOpacity(months[props.index]?.status)}
                      inkHatchId={inkHatchId}
                      grayHatchId={grayHatchId}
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
