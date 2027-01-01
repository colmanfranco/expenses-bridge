import type { CategorizedRow } from './categorize.ts';

// Stub for the RED step: the signatures exist, the behavior does not.
type AmountRange = { min: number | null; max: number | null };

export const MAX_STOPS = 200;

export function amountStops(_minMinor: number, _maxMinor: number): number[] {
  return [];
}

export function expenseStops(_rows: readonly CategorizedRow[]): number[] {
  return [];
}

export function nearestStopIndex(_stops: readonly number[], _cents: number): number {
  return 0;
}

export function toRange(_stops: readonly number[], _lowIdx: number, _highIdx: number): AmountRange {
  return { min: 0, max: 0 };
}

export function fromRange(_stops: readonly number[], _range: AmountRange): [number, number] {
  return [-1, -1];
}
