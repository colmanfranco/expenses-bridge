import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { formatEur, formatShare } from '../../domain/format.ts';
import type { InsightFilters } from '../../domain/insights.ts';
import { EMPTY_INSIGHT_FILTERS } from '../../domain/insights.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { InsightsPage } from './InsightsPage.tsx';

const TOKEN = 'tSYNTH12345';
const TODAY = '2026-12-15';

const snapshot = snapshotSchema.parse(syntheticSnapshot);

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

const entry = (id: string, value: string, category: string): Snapshot['entries'][number] => ({
  id,
  date: '2026-12-02 10:00:00.000000',
  description: `Gasto ${id}`,
  typeTransaction: 'NORMAL',
  status: 'ACTIVE',
  amount: { value, currency: 'EUR' },
  payerUuid: 'mem-a',
  category,
  categoryCustom: '',
});

function page(ledger: Ledger, filters: InsightFilters = EMPTY_INSIGHT_FILTERS) {
  return (
    <InsightsPage
      ledger={ledger}
      token={TOKEN}
      draft={filters}
      applied={filters}
      onDraft={() => {}}
      onApply={() => {}}
      onClear={() => {}}
      onDrill={() => {}}
      today={TODAY}
    />
  );
}

// The card's drill buttons, in document order.
function rows() {
  const card = screen.getByRole('heading', { name: es.categoryTitle }).closest('section');
  if (card === null) throw new Error('no category card');
  return within(card).getAllByRole('button');
}

// jest-dom collapses every whitespace run, the non-breaking spaces of es-ES included, so the expected
// text has to be collapsed the same way.
const ws = (text: string) => text.replace(/\s+/g, ' ');

const bar = (row: HTMLElement) => {
  const fill = row.querySelector<HTMLElement>('[data-bar]');
  if (fill === null) throw new Error('no bar');
  return fill;
};

// '1.234,56 €' as 123456: every digit of an es-ES euro amount, in order.
const minorOf = (text: string) => Number(text.replace(/\D/g, ''));

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

describe('ranked category rows (INS-02, D-08, D-09, D-17)', () => {
  // 600 + 300 + 90 + 10 untagged = 1.000,00 EUR.
  const ledger = inline([
    entry('a', '-600.00', 'GROCERIES'),
    entry('b', '-300.00', 'TRANSPORT'),
    entry('c', '-90.00', 'FOOD_AND_DRINK'),
    entry('d', '-10.00', 'UNCATEGORIZED'),
  ]);

  it('lists the categories largest first with amount and share of the Total', () => {
    render(page(ledger));
    expect(rows().map((row) => row.getAttribute('aria-label'))).toEqual([
      es.categoryRowLabel('Compras', formatEur(60000), formatShare(0.6)),
      es.categoryRowLabel('Transporte', formatEur(30000), formatShare(0.3)),
      es.categoryRowLabel('Comida y bebida', formatEur(9000), formatShare(0.09)),
      es.categoryRowLabel(es.uncategorized, formatEur(1000), formatShare(0.01)),
    ]);
    expect(rows()[0]).toHaveTextContent(ws(`Compras${formatEur(60000)}60 %`));
  });

  it('sizes each bar against the largest category, not the Total', () => {
    render(page(ledger));
    const [first, second, third] = rows().map(bar);
    expect(first?.style.width).toBe('100%');
    expect(second?.style.width).toBe('50%');
    expect(third?.style.width).toBe('15%');
  });

  it('fills a category bar with its chart color and Sin categoría with the hatch', () => {
    render(page(ledger));
    const [first, , , untagged] = rows().map(bar);
    expect(first).toHaveAttribute('data-cat', 'green');
    expect(first).toHaveClass('bg-(--cat-chart)');
    expect(untagged).not.toHaveAttribute('data-cat');
    expect(untagged?.style.backgroundImage).toContain('repeating-linear-gradient(45deg');
  });

  it('prints amounts that add up to the Total tile, to the cent', () => {
    render(page(ledger));
    // The amount is what sits between the label's colon and the comma before the share.
    const amountOf = (row: HTMLElement) =>
      minorOf(/: (\S+)\s€, /.exec(row.getAttribute('aria-label') ?? '')?.[1] ?? '');
    const printed = rows().reduce((sum, row) => sum + amountOf(row), 0);
    expect(printed).toBe(100000);
    expect(screen.getByText(es.statTotal).parentElement).toHaveTextContent(ws(formatEur(printed)));
  });

  it('shows <1 % and a 2px bar for a category below one percent of the Total', () => {
    render(page(inline([entry('a', '-999.60', 'GROCERIES'), entry('b', '-0.40', 'TRANSPORT')])));
    const small = rows()[1];
    if (small === undefined) throw new Error('no second row');
    expect(small).toHaveTextContent(ws('<1 %'));
    expect(bar(small).style.minWidth).toBe('2px');
  });
});
