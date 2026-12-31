import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { snapshotSchema } from '../../shared/snapshot.ts';
import { categorizeRows } from '../../src/domain/categorize.ts';
import {
  buildMonths,
  categoryTotals,
  countedRows,
  EMPTY_INSIGHT_FILTERS,
  payerTotals,
} from '../../src/domain/insights.ts';
import { normalize } from '../../src/domain/normalize.ts';

// Real-data reconciliation of the three Resumen views (D-08). The input lives in the gitignored
// .private/ directory, so this file embeds no real value and is skipped on a clean checkout.
// Assertions compare numbers only: no amount, name or token is ever printed.
const snapshotPath = resolve(import.meta.dirname, '../../.private/snapshot.json');
const available = existsSync(snapshotPath);

describe.skipIf(!available)('real tricount: monthly, category and payer views', () => {
  const ledger = () =>
    normalize(snapshotSchema.parse(JSON.parse(readFileSync(snapshotPath, 'utf8'))));
  const sum = (list: { totalMinor: number }[]) => list.reduce((acc, x) => acc + x.totalMinor, 0);

  it('each add up to the Total of the ledger for empty filters', () => {
    const { rows: ledgerRows, totalSpentMinor } = ledger();
    const rows = categorizeRows(ledgerRows, { customCategories: [] });
    const counted = countedRows(rows, EMPTY_INSIGHT_FILTERS);
    const today = Temporal.Now.plainDateISO().toString();
    expect(sum(buildMonths(rows, EMPTY_INSIGHT_FILTERS, today))).toBe(totalSpentMinor);
    expect(sum(categoryTotals(counted))).toBe(totalSpentMinor);
    expect(sum(payerTotals(counted))).toBe(totalSpentMinor);
  });
});
