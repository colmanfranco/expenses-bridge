import { shortMonth } from '../../domain/format.ts';
import type { MonthStatus } from '../../domain/insights.ts';

// Pieces both Resumen charts (monthly stacked bars, payer trend) draw the same way.

// The month name opens a sentence, so its first letter is upper case.
export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// Axis tick text: small and gray, like the rest of the secondary copy.
export const TICK = { className: 'text-sm', fill: 'var(--color-gray-600)' };

// 'ene' on every tick, with the two-digit year on January and on the first tick of the axis.
export function monthTickFormatter(month: string, index: number): string {
  return shortMonth(month, index === 0 || month.endsWith('-01'));
}

// A month that is running or cut by the Desde / Hasta bounds is drawn faded (D-14).
const FADED_OPACITY = 0.45;

export function fadeOpacity(status: MonthStatus | undefined): number {
  return status === 'full' ? 1 : FADED_OPACITY;
}

// The 45-degree hatch on gray-100: a 2px stripe on a 6px pitch. Two charts on one page must not share
// an id, so the caller passes a `useId()` value; the stripe class is a literal from the caller, never
// built from data.
export function HatchPattern({ id, stripeClassName }: { id: string; stripeClassName: string }) {
  return (
    <defs>
      <pattern
        id={id}
        width={6}
        height={6}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width={6} height={6} className="fill-gray-100" />
        <line x1={0} y1={0} x2={0} y2={6} strokeWidth={2} className={stripeClassName} />
      </pattern>
    </defs>
  );
}
