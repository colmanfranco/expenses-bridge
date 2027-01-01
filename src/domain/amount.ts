import type { CategorizedRow } from './categorize.ts';

// Integer cents, inclusive, null = open end (declared here until filter.ts owns the type).
type AmountRange = { min: number | null; max: number | null };

// Upper bound on the stops of one slider: a malformed upstream amount cannot build a huge array (T-03.1-02).
export const MAX_STOPS = 200;

// The D-08 tiers as [upToEuros, stepEuros]: 1 € steps to 20 €, 5 € to 100 €, 10 € to 250 €, 50 € to
// 1.000 €, 100 € to 5.000 €, 500 € to 10.000 €; beyond that 1,5 / 2 / 3 / 5 / 7,5 / 10 x 10^k euros.
const TIERS: readonly (readonly [number, number])[] = [
  [20, 1],
  [100, 5],
  [250, 10],
  [1000, 50],
  [5000, 100],
  [10000, 500],
];
const GEOMETRIC = [1.5, 2, 3, 5, 7.5, 10];

// The non-negative ladder in whole euros, ascending, up to `limit` euros. Generated lazily, so no
// array longer than the requested range is ever built.
function ladderUpTo(limit: number): number[] {
  const out = [0];
  let at = 0;
  for (const [upTo, step] of TIERS) {
    while (at + step <= upTo && at + step <= limit) {
      at += step;
      out.push(at);
    }
    if (at + step > limit) return out;
  }
  for (let power = 10_000; power <= limit; power *= 10) {
    for (const factor of GEOMETRIC) {
      const value = factor * power;
      if (value > limit) return out;
      out.push(value);
    }
  }
  return out;
}

// The slider stops in cents for a tricount whose smallest and largest expense are given in cents.
// The first stop is the smallest rounded down to whole euros and the last the largest rounded up
// (D-07), never widened to a ladder stop; only the ladder stops strictly between them are added
// (D-08). Negative stops mirror the ladder: a refund-style expense can be negative.
export function amountStops(minMinor: number, maxMinor: number): number[] {
  if (!Number.isFinite(minMinor) || !Number.isFinite(maxMinor)) return [];
  const lo = Math.floor(minMinor / 100);
  const hi = Math.ceil(maxMinor / 100);
  if (lo >= hi) return [lo * 100];
  const ladder = ladderUpTo(Math.max(Math.abs(lo), Math.abs(hi)));
  const interior = new Set<number>();
  for (const value of ladder) {
    if (value > lo && value < hi) interior.add(value);
    if (-value > lo && -value < hi) interior.add(-value);
  }
  let middle = [...interior].sort((a, b) => a - b);
  const room = MAX_STOPS - 2;
  if (middle.length > room) {
    const last = middle.length - 1;
    middle = Array.from({ length: room }, (_, i) => middle[Math.round((i * last) / (room - 1))]);
  }
  return [lo, ...middle, hi].map((euros) => euros * 100);
}

export function expenseStops(rows: readonly CategorizedRow[]): number[] {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const row of rows) {
    if (row.kind !== 'expense') continue;
    if (row.amountMinor < min) min = row.amountMinor;
    if (row.amountMinor > max) max = row.amountMinor;
  }
  return min > max ? [] : amountStops(min, max);
}

// The index of the stop closest to `cents`: clamped to the ends, the lower index on a tie.
export function nearestStopIndex(stops: readonly number[], cents: number): number {
  let best = 0;
  for (let i = 1; i < stops.length; i++) {
    if (Math.abs((stops[i] as number) - cents) < Math.abs((stops[best] as number) - cents))
      best = i;
  }
  return best;
}

// Slider handles to a stored range: a handle at an end means that side is off (D-07).
export function toRange(stops: readonly number[], lowIdx: number, highIdx: number): AmountRange {
  const last = stops.length - 1;
  return {
    min: lowIdx <= 0 ? null : (stops[lowIdx] as number),
    max: highIdx >= last ? null : (stops[highIdx] as number),
  };
}

// A stored range back to handle positions. A stored value that is no longer a stop after a refresh
// shows at the nearest stop (RESEARCH Pitfall 2); the filter itself still compares the exact cents.
export function fromRange(stops: readonly number[], range: AmountRange): [number, number] {
  const last = Math.max(0, stops.length - 1);
  return [
    range.min === null ? 0 : nearestStopIndex(stops, range.min),
    range.max === null ? last : nearestStopIndex(stops, range.max),
  ];
}
