import { formatEur, formatShare } from '../../domain/format.ts';
import { share } from '../../domain/insights.ts';
import { es } from '../../i18n/es.ts';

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

// Pagado por (INS-03, D-12): a split bar and one row per payer with its share and amount, largest
// first. The payer totals add up to the filtered Total (D-08), so the share needs no extra prop.
// Names are untrusted text and only ever render as React text nodes. Rows are not interactive.
export function PayerCard({
  payers,
}: {
  payers: readonly { payerName: string; totalMinor: number }[];
}) {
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
    </section>
  );
}
