import { describe, expect, it } from 'vitest';
import {
  amountStops,
  expenseStops,
  fromRange,
  MAX_STOPS,
  nearestStopIndex,
  toRange,
} from '../../src/domain/amount.ts';
import type { CategorizedRow } from '../../src/domain/categorize.ts';
import { nameKey } from '../../src/domain/names.ts';

function row(amountMinor: number, kind: CategorizedRow['kind'] = 'expense'): CategorizedRow {
  return {
    id: `r-${amountMinor}-${kind}`,
    sortKey: '2026-12-01T10:00:00.000000',
    date: '2026-12-01',
    month: '2026-12',
    name: 'x',
    nameKey: nameKey('x'),
    amountMinor,
    kind,
    status: 'ACTIVE',
    payerName: 'Persona A',
    counts: true,
    excludedReason: null,
    tricount: { standard: '', custom: '' },
    categoryId: 'none',
    source: 'none',
  };
}

function strictlyIncreasing(stops: readonly number[]): boolean {
  return stops.every((stop, i) => i === 0 || stop > (stops[i - 1] as number));
}

describe('amountStops: the D-08 ladder between the exact rounded-out ends (D-07)', () => {
  it('runs from the exact min to the exact max of a 2 € to 2.450 € tricount in 80 stops', () => {
    const stops = amountStops(200, 245000);
    expect(stops[0]).toBe(200);
    expect(stops.at(-1)).toBe(245000);
    expect(stops[stops.length - 2]).toBe(240000);
    expect(stops).toHaveLength(80);
    expect(strictlyIncreasing(stops)).toBe(true);
    expect(stops.every((stop) => stop % 100 === 0)).toBe(true);
    for (const cents of [2000, 2500, 10000, 11000, 25000, 30000, 100000, 110000]) {
      expect(stops).toContain(cents);
    }
  });

  it('never widens an end to a ladder stop outside it', () => {
    const low = amountStops(2600, 245000);
    expect(low[0]).toBe(2600);
    expect(low).toHaveLength(61);
    expect(amountStops(200, 245001).at(-1)).toBe(245100);
  });

  it('rounds a one-value range out to whole euros, and gives a single stop for an exact euro', () => {
    expect(amountStops(1234, 1234)).toEqual([1200, 1300]);
    expect(amountStops(1200, 1200)).toEqual([1200]);
  });

  it('caps the stops at MAX_STOPS and keeps both exact ends when thinning', () => {
    const huge = 100_000_000_000_000;
    const positive = amountStops(0, huge);
    expect(positive.length).toBeLessThanOrEqual(MAX_STOPS);
    expect(positive[0]).toBe(0);
    expect(positive.at(-1)).toBe(huge);

    const both = amountStops(-huge, huge);
    expect(both).toHaveLength(MAX_STOPS);
    expect(both[0]).toBe(-huge);
    expect(both.at(-1)).toBe(huge);
    expect(strictlyIncreasing(both)).toBe(true);
  });

  it('mirrors the ladder below zero', () => {
    const stops = amountStops(-5000, 3000);
    expect(stops[0]).toBe(-5000);
    expect(stops.at(-1)).toBe(3000);
    for (const cents of [-2000, 0, 3000]) expect(stops).toContain(cents);
    expect(strictlyIncreasing(stops)).toBe(true);
  });

  it('follows 1 / 1,5 / 2 / 3 / 5 / 7,5 x 10^k euros above 10.000 €', () => {
    const stops = amountStops(0, 1_000_000_000);
    const at = stops.indexOf(1_000_000);
    expect(at).toBeGreaterThan(-1);
    expect(stops.slice(at, at + 7)).toEqual([
      1_000_000, 1_500_000, 2_000_000, 3_000_000, 5_000_000, 7_500_000, 10_000_000,
    ]);
  });

  it('returns no stops for an amount that is not a finite number', () => {
    expect(amountStops(Number.NaN, 100)).toEqual([]);
    expect(amountStops(0, Number.POSITIVE_INFINITY)).toEqual([]);
  });
});

describe('expenseStops', () => {
  it('is empty when there is no expense row', () => {
    expect(expenseStops([])).toEqual([]);
    expect(expenseStops([row(5000, 'income'), row(900, 'transfer')])).toEqual([]);
  });

  it('finds min and max over expense rows only', () => {
    const stops = expenseStops([
      row(300),
      row(245000),
      row(99999999, 'income'),
      row(1, 'transfer'),
      row(1500),
    ]);
    expect(stops[0]).toBe(300);
    expect(stops.at(-1)).toBe(245000);
  });
});

describe('nearestStopIndex', () => {
  const stops = [200, 300, 400, 1000];

  it('clamps below the first and above the last stop', () => {
    expect(nearestStopIndex(stops, -500)).toBe(0);
    expect(nearestStopIndex(stops, 5_000_000)).toBe(3);
  });

  it('picks the nearest stop and the lower index on a tie', () => {
    expect(nearestStopIndex(stops, 340)).toBe(1);
    expect(nearestStopIndex(stops, 360)).toBe(2);
    expect(nearestStopIndex(stops, 350)).toBe(1);
    expect(nearestStopIndex(stops, 400)).toBe(2);
  });
});

describe('toRange and fromRange', () => {
  const stops = [200, 300, 400, 500, 600, 700, 800];
  const last = stops.length - 1;

  it('stores null at the slider ends and cents in between (D-07)', () => {
    expect(toRange(stops, 0, last)).toEqual({ min: null, max: null });
    expect(toRange(stops, 2, 5)).toEqual({ min: stops[2], max: stops[5] });
    expect(toRange(stops, 0, 3)).toEqual({ min: null, max: stops[3] });
    expect(toRange(stops, 3, last)).toEqual({ min: stops[3], max: null });
  });

  it('maps an empty range to the ends and stored cents to the nearest stop', () => {
    expect(fromRange(stops, { min: null, max: null })).toEqual([0, last]);
    expect(fromRange(stops, { min: 430, max: 610 })).toEqual([2, 4]);
    const real = amountStops(200, 245000);
    expect(fromRange(real, { min: 2050, max: null })).toEqual([
      real.indexOf(2000),
      real.length - 1,
    ]);
  });
});
