import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { monthLabel } from '../../domain/format.ts';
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

const entry = (
  id: string,
  value: string,
  payerUuid: string,
  category = 'GROCERIES',
  date = '2026-12-02',
): Snapshot['entries'][number] => ({
  id,
  date: `${date} 10:00:00.000000`,
  description: `Gasto ${id}`,
  typeTransaction: 'NORMAL',
  status: 'ACTIVE',
  amount: { value, currency: 'EUR' },
  payerUuid,
  category,
  categoryCustom: '',
});

function page(ledger: Ledger, filters: InsightFilters = EMPTY_INSIGHT_FILTERS) {
  return (
    <InsightsPage
      ledger={ledger}
      token={TOKEN}
      filters={filters}
      onFiltersChange={() => {}}
      onDrill={() => {}}
      today={TODAY}
    />
  );
}

function card() {
  const section = screen.getByRole('heading', { name: es.payerTitle }).closest('section');
  if (section === null) throw new Error('no payer card');
  return section;
}

// jest-dom collapses every whitespace run, the non-breaking spaces of es-ES included.
const ws = (text: string) => text.replace(/\s+/g, ' ');

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

describe('Pagado por rows (INS-03, D-12)', () => {
  const ledger = inline([entry('a', '-712.34', 'mem-a'), entry('b', '-515.86', 'mem-b')]);

  it('lists the payers largest first with share and amount', () => {
    render(page(ledger));
    const items = within(card()).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(ws('Persona A58 % · 712,34 €'));
    expect(items[1]).toHaveTextContent(ws('Persona B42 % · 515,86 €'));
  });

  it('prints amounts that add up to the Total tile', () => {
    render(page(ledger));
    const printed = within(card())
      .getAllByRole('listitem')
      .reduce(
        (sum, item) =>
          sum + Number(/· (\S+)\s€/.exec(item.textContent ?? '')?.[1]?.replace(/\D/g, '')),
        0,
      );
    expect(printed).toBe(122820);
    expect(screen.getByText(es.statTotal).parentElement).toHaveTextContent(ws('1.228,20 €'));
  });

  it('draws one split segment per payer in ink styles, never a category color', () => {
    const { container } = render(page(ledger));
    const segments = container.querySelectorAll('[data-split]');
    expect(segments).toHaveLength(2);
    expect(segments[0]).toHaveClass('bg-gray-900');
    expect((segments[1] as HTMLElement).style.backgroundImage).toContain(
      'repeating-linear-gradient',
    );
    expect(card().querySelector('[data-cat]')).toBeNull();
  });
});

describe('one payer (zero-one-many)', () => {
  it('reads 100 % on the payer row, with one split segment and a single category at 100 %', () => {
    const { container } = render(
      page(inline([entry('a', '-60.00', 'mem-a'), entry('b', '-40.00', 'mem-a')])),
    );
    expect(within(card()).getByRole('listitem')).toHaveTextContent(ws('Persona A100 % · 100,00 €'));
    expect(container.querySelectorAll('[data-split]')).toHaveLength(1);
    const categories = screen.getByRole('heading', { name: es.categoryTitle }).closest('section');
    if (categories === null) throw new Error('no category card');
    const rows = within(categories).getAllByRole('button');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent(ws('100 %'));
  });
});

describe('Pagado por trend per month (D-12)', () => {
  // October: A only; November: nobody (a zero month); December (running): A and B.
  const ledger = inline([
    entry('a', '-40.00', 'mem-a', 'GROCERIES', '2026-10-05'),
    entry('b', '-30.00', 'mem-b', 'TRANSPORT', '2026-09-05'),
    entry('c', '-25.50', 'mem-a', 'GROCERIES', '2026-12-02'),
    entry('d', '-10.00', 'mem-b', 'GROCERIES', '2026-12-03'),
  ]);

  const payerRects = (container: HTMLElement) => [
    ...container.querySelectorAll<SVGRectElement>('rect[data-payer]'),
  ];

  it('labels the chart with both payer names and the months covered', () => {
    render(page(ledger));
    const chart = within(card()).getByRole('img');
    expect(chart).toHaveAttribute(
      'aria-label',
      es.payerChartLabel(['Persona A', 'Persona B'], monthLabel('2026-09'), monthLabel('2026-12')),
    );
    expect(within(card()).getByRole('heading', { name: es.byMonth })).toBeInTheDocument();
  });

  it('draws one rect per payer per non-zero month, none for a zero month', () => {
    const { container } = render(page(ledger));
    const drawn = payerRects(container).map(
      (rect) => `${rect.getAttribute('data-payer')}@${rect.getAttribute('data-payer-month')}`,
    );
    // Payer 0 is Persona A (65,50 in total), payer 1 is Persona B (40,00).
    expect(drawn.sort()).toEqual(['0@2026-10', '0@2026-12', '1@2026-09', '1@2026-12']);
  });

  it('groups the bars of a month side by side on one baseline instead of stacking them', () => {
    const { container } = render(page(ledger));
    const december = payerRects(container).filter(
      (rect) => rect.getAttribute('data-payer-month') === '2026-12',
    );
    expect(december).toHaveLength(2);
    const [first, second] = december;
    expect(first?.getAttribute('x')).not.toBe(second?.getAttribute('x'));
    const bottom = (rect?: SVGRectElement) =>
      Number(rect?.getAttribute('y')) + Number(rect?.getAttribute('height'));
    expect(bottom(first)).toBeCloseTo(bottom(second), 5);
  });

  it('fades the running month at 0.45 and keeps full months at 1', () => {
    const { container } = render(page(ledger));
    expect(payerRects(container).length).toBeGreaterThan(0);
    for (const rect of payerRects(container)) {
      const month = rect.getAttribute('data-payer-month');
      expect(rect).toHaveAttribute('opacity', month === '2026-12' ? '0.45' : '1');
    }
  });

  it('hatches payer 2 with a pattern id the monthly chart does not use', () => {
    const { container } = render(page(ledger));
    const monthly = screen.getByRole('heading', { name: es.monthlyTitle }).closest('section');
    const monthlyIds = [...(monthly?.querySelectorAll('pattern') ?? [])].map((p) => p.id);
    const payerIds = [...card().querySelectorAll('pattern')].map((p) => p.id);
    // The year chart of Gasto por mes is one solid colour and draws no pattern.
    expect(monthlyIds).toHaveLength(0);
    expect(payerIds.length).toBeGreaterThan(0);
    const second = payerRects(container).find((rect) => rect.getAttribute('data-payer') === '1');
    const used = /^url\(#(.+)\)$/.exec(second?.getAttribute('fill') ?? '')?.[1];
    expect(payerIds).toContain(used);
    expect(monthlyIds).not.toContain(used);
  });
});
