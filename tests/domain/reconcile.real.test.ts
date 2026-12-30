import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { snapshotSchema } from '../../shared/snapshot.ts';
import { normalize, POLICY_KEY } from '../../src/domain/normalize.ts';

// Real-data reconciliation. The inputs live in the gitignored .private/ directory, so this file
// embeds no real value and is skipped on a clean checkout. It compares the app's normalizer with
// the independent candidate computation of scripts/capture.ts, which the user matched against the
// Tricount app (D-18). Assertions only: nothing is printed.
const root = resolve(import.meta.dirname, '../..');
const snapshotPath = resolve(root, '.private/snapshot.json');
const candidatesPath = resolve(root, '.private/candidates.json');
const summaryPath = resolve(root, '.private/capture-summary.json');

const available = existsSync(snapshotPath) && existsSync(candidatesPath);

describe.skipIf(!available || POLICY_KEY === 'CUSTOM')('real tricount reconciliation', () => {
  const snapshot = () => snapshotSchema.parse(JSON.parse(readFileSync(snapshotPath, 'utf8')));
  const candidates = () => JSON.parse(readFileSync(candidatesPath, 'utf8'));

  it('totals spending exactly like the independent capture computation', () => {
    const expected = candidates().candidates[POLICY_KEY].spendingMinor;
    expect(normalize(snapshot()).totalSpentMinor).toBe(expected);
  });

  it('counts as many expenses as the independent computation', () => {
    const expected = candidates().candidates[POLICY_KEY].expenseCount;
    const counting = normalize(snapshot()).rows.filter((row) => row.counts).length;
    expect(counting).toBe(expected);
  });

  it('accounts for every upstream entry: shown + hidden + dropped', () => {
    const current = snapshot();
    const ledger = normalize(current);
    expect(ledger.rows.length + ledger.diagnostics.hiddenCount + ledger.diagnostics.dropped).toBe(
      current.diagnostics.totalUpstreamEntries,
    );
  });

  it.skipIf(!existsSync(summaryPath))(
    'keeps the calendar date of the near-midnight entries as the upstream text writes it',
    () => {
      const summary = JSON.parse(readFileSync(summaryPath, 'utf8')) as {
        nearMidnight?: { date: string; amountValue: string }[];
      };
      const current = snapshot();
      const ledger = normalize(current);
      const near = summary.nearMidnight ?? [];
      expect(near.length).toBeGreaterThan(0);
      for (const { date, amountValue } of near) {
        const entry = current.entries.find(
          (e) => e.date === date && e.amount.value.trim() === amountValue.trim(),
        );
        const row = ledger.rows.find((r) => r.id === entry?.id);
        expect(row?.date).toBe(date.slice(0, 10));
        expect(row?.month).toBe(date.slice(0, 7));
      }
    },
  );
});
