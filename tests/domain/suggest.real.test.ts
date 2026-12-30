import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { snapshotSchema } from '../../shared/snapshot.ts';
import { normalize } from '../../src/domain/normalize.ts';
import { suggestCategory } from '../../src/domain/suggest.ts';

// Real-data coverage floor of the keyword table (D-14). The snapshot lives in the gitignored
// .private/ directory, so this file embeds no real value and is skipped on a clean checkout.
// Assertions only: no name, count or ratio is printed.
const snapshotPath = resolve(import.meta.dirname, '../../.private/snapshot.json');

describe.skipIf(!existsSync(snapshotPath))('keyword suggestions on the real tricount', () => {
  const expenseRows = () =>
    normalize(snapshotSchema.parse(JSON.parse(readFileSync(snapshotPath, 'utf8')))).rows.filter(
      (row) => row.kind === 'expense',
    );

  it('suggests a category for at least 55% of distinct expense names', () => {
    const keys = new Set(expenseRows().map((row) => row.nameKey));
    const covered = [...keys].filter((key) => suggestCategory(key) !== null).length;
    expect(covered / keys.size).toBeGreaterThanOrEqual(0.55);
  });

  it('suggests a category for at least 60% of expense entries', () => {
    const rows = expenseRows();
    const covered = rows.filter((row) => suggestCategory(row.nameKey) !== null).length;
    expect(covered / rows.length).toBeGreaterThanOrEqual(0.6);
  });
});
