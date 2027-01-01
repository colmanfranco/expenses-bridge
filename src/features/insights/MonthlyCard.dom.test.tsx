import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import type { InsightFilters } from '../../domain/insights.ts';
import { EMPTY_INSIGHT_FILTERS } from '../../domain/insights.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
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
  date: string,
  value: string,
  category: string,
  overrides: Partial<Snapshot['entries'][number]> = {},
): Snapshot['entries'][number] => ({
  id,
  date: `${date} 10:00:00.000000`,
  description: `Gasto ${id}`,
  typeTransaction: 'NORMAL',
  status: 'ACTIVE',
  amount: { value, currency: 'EUR' },
  payerUuid: 'mem-a',
  category,
  categoryCustom: '',
  ...overrides,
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

const rectsOf = (container: HTMLElement, month: string) =>
  [...container.querySelectorAll('rect[data-month]')].filter(
    (rect) => rect.getAttribute('data-month') === month,
  );

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

const threeMonths = inline([
  entry('a', '2026-10-05', '-40.00', 'GROCERIES'),
  entry('b', '2026-11-05', '-30.00', 'TRANSPORT'),
  entry('c', '2026-12-02', '-25.50', 'GROCERIES'),
]);

describe('incomplete months (D-14)', () => {
  it('draws the running month at 0.45 opacity and full months at 1, and names the running month', () => {
    const { container } = render(page(threeMonths));
    expect(rectsOf(container, '2026-10').length).toBeGreaterThan(0);
    for (const rect of rectsOf(container, '2026-10')) expect(rect).toHaveAttribute('opacity', '1');
    expect(rectsOf(container, '2026-12').length).toBeGreaterThan(0);
    for (const rect of rectsOf(container, '2026-12')) {
      expect(rect).toHaveAttribute('opacity', '0.45');
    }
    expect(
      screen.getByText(
        'Diciembre está en curso. Los meses tenues no cuentan en el promedio ni en la mediana.',
      ),
    ).toBeInTheDocument();
  });

  it('fades and names each month the Desde bound cuts, in axis order', () => {
    const { container } = render(
      page(threeMonths, { ...EMPTY_INSIGHT_FILTERS, period: { from: '2026-11-10', to: null } }),
    );
    for (const rect of rectsOf(container, '2026-11'))
      expect(rect).toHaveAttribute('opacity', '0.45');
    expect(
      screen.getByText(
        'Noviembre queda recortado por las fechas elegidas. Diciembre está en curso. Los meses tenues no cuentan en el promedio ni en la mediana.',
      ),
    ).toBeInTheDocument();
  });

  it('shows no caption when every month is full', () => {
    const { container } = render(
      page(threeMonths, { ...EMPTY_INSIGHT_FILTERS, period: { from: null, to: '2026-11-30' } }),
    );
    for (const rect of container.querySelectorAll('rect[data-month]')) {
      expect(rect).toHaveAttribute('opacity', '1');
    }
    expect(screen.queryByText(/Los meses tenues/)).toBeNull();
  });
});

describe('Sin categoría hatch (D-17)', () => {
  const untagged = inline([
    entry('a', '2026-10-05', '-40.00', 'GROCERIES'),
    entry('b', '2026-10-06', '-12.00', 'UNCATEGORIZED'),
  ]);

  it('fills the Sin categoría segment with a pattern of the same SVG, not a solid color', () => {
    const { container } = render(page(untagged));
    const hatched = [...container.querySelectorAll('rect')].filter((rect) =>
      (rect.getAttribute('fill') ?? '').startsWith('url(#'),
    );
    expect(hatched.length).toBeGreaterThan(0);
    for (const rect of hatched) {
      expect(rect).not.toHaveAttribute('data-cat');
      const id = (rect.getAttribute('fill') ?? '').slice(5, -1);
      // The chart is the labelled image; the toolbar's filter icon is an svg too.
      expect(
        screen
          .getByRole('img', { name: /^Gasto por mes/ })
          .querySelector(`pattern[id="${CSS.escape(id)}"]`),
      ).not.toBeNull();
    }
    expect(container.querySelectorAll('rect[data-cat="green"]').length).toBeGreaterThan(0);
  });

  it('gives two cards on one page different pattern ids', () => {
    const { container } = render(
      <>
        {page(untagged)}
        {page(untagged)}
      </>,
    );
    // Each page also carries the payer chart's two patterns; no id repeats across all of them.
    const ids = [...container.querySelectorAll('pattern')].map((pattern) => pattern.id);
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('bar width and the empty state', () => {
  it('draws one month as one bar no wider than 48px', () => {
    const { container } = render(page(inline([entry('a', '2026-10-05', '-40.00', 'GROCERIES')])));
    const rects = container.querySelectorAll('rect[data-month]');
    expect(rects.length).toBeGreaterThan(0);
    for (const rect of rects) expect(Number(rect.getAttribute('width'))).toBeLessThanOrEqual(48);
  });

  it('replaces the chart with the no-spending copy when nothing counts', () => {
    const empty = inline([
      entry('a', '2026-10-05', '40.00', 'GROCERIES', { typeTransaction: 'INCOME' }),
    ]);
    render(page(empty));
    expect(
      screen.getByText('Todavía no hay gastos que resumir en este tricount.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Gasto por mes' })).toBeNull();
  });
});

describe('es-ES axis ticks (INS-10)', () => {
  // Recharts draws the tick labels in a layer of their own, apart from the axis group, so the axes
  // are told apart by the label: the Y ticks are amounts, the X ticks are months.
  const ticks = (container: HTMLElement) => {
    // Only the monthly card: the Pagado por chart below it draws ticks of its own.
    const card = within(container)
      .getByRole('heading', { name: 'Gasto por mes' })
      .closest('section');
    const all = [
      ...(card ?? container).querySelectorAll('.recharts-cartesian-axis-tick-value'),
    ].map((tick) => (tick.textContent ?? '').replace(/\u00a0/g, ' '));
    return {
      x: all.filter((text) => !text.endsWith('€')),
      y: all.filter((text) => text.endsWith('€')),
    };
  };

  it('prints short month names, with the year on the first tick and on January', () => {
    const across = inline([
      entry('a', '2025-11-05', '-40.00', 'GROCERIES'),
      entry('b', '2026-01-05', '-30.00', 'GROCERIES'),
      entry('c', '2026-02-05', '-30.00', 'GROCERIES'),
    ]);
    const { container } = render(page(across));
    expect(ticks(container).x).toEqual(['nov 25', 'dic', 'ene 26', 'feb']);
  });

  it('prints the Y ticks as whole euros', () => {
    const big = inline([entry('a', '2026-10-05', '-1500.00', 'GROCERIES')]);
    const { container } = render(page(big));
    const { y } = ticks(container);
    expect(y.length).toBeGreaterThan(1);
    expect(y).toContain('1.200 €');
    for (const label of y) expect(label).toMatch(/^[\d.]+ €$/);
  });
});

describe('legend chips (INS-01, D-08)', () => {
  const mixed = inline([
    entry('a', '2026-10-05', '-40.00', 'GROCERIES'),
    entry('b', '2026-11-05', '-30.00', 'TRANSPORT'),
    entry('c', '2026-11-06', '-20.00', 'RENT_AND_UTILITIES'),
    entry('d', '2026-12-02', '-12.00', 'UNCATEGORIZED'),
  ]);

  const section = (title: string) => {
    const found = screen.getByRole('heading', { name: title }).closest('section');
    if (found === null) throw new Error(`no card ${title}`);
    return found;
  };
  const legend = () =>
    within(section('Gasto por mes')).getByRole('group', { name: 'Categorías visibles' });
  const chip = (name: string) => within(legend()).getByRole('button', { name });

  it('lists one pressed chip per category with spending, in stack order', () => {
    render(page(mixed));
    const chips = within(legend()).getAllByRole('button');
    expect(chips.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Compras',
      'Transporte',
      'Alquiler y cargos',
      'Sin categoría',
    ]);
    for (const button of chips) expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it('hides a category from the bars only and leaves stats, list and months alone', () => {
    const { container } = render(page(mixed));
    const totalBefore = section('Gasto por categoría').textContent;
    const stats = () => section('Gasto por mes').previousElementSibling?.textContent;
    const statsBefore = stats();
    expect(statsBefore).toContain('Promedio mensual');
    expect(container.querySelectorAll('rect[data-cat="green"]').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Mostrar todas/)).toBeNull();

    fireEvent.click(chip('Compras'));

    expect(chip('Compras')).toHaveAttribute('aria-pressed', 'false');
    expect(container.querySelectorAll('rect[data-cat="green"]').length).toBe(0);
    expect(container.querySelectorAll('rect[data-cat="blue"]').length).toBeGreaterThan(0);
    expect(section('Gasto por categoría').textContent).toBe(totalBefore);
    expect(stats()).toBe(statsBefore);
    expect(
      screen.getByRole('button', { name: '1 categoría oculta · Mostrar todas' }),
    ).toBeInTheDocument();
  });

  it('counts two hidden categories and Mostrar todas brings every chip back', () => {
    const { container } = render(page(mixed));
    fireEvent.click(chip('Compras'));
    fireEvent.click(chip('Transporte'));
    expect(
      screen.getByRole('button', { name: '2 categorías ocultas · Mostrar todas' }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll('rect[data-cat="blue"]').length).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: /Mostrar todas/ }));

    for (const button of within(legend()).getAllByRole('button')) {
      expect(button).toHaveAttribute('aria-pressed', 'true');
    }
    expect(screen.queryByText(/Mostrar todas/)).toBeNull();
    expect(container.querySelectorAll('rect[data-cat="green"]').length).toBeGreaterThan(0);
  });

  it('keeps the colors of the shown categories when others are hidden', () => {
    const { container } = render(page(mixed));
    fireEvent.click(chip('Compras'));
    expect(container.querySelectorAll('rect[data-cat="amber"]').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('rect[data-cat="blue"]').length).toBeGreaterThan(0);
  });

  it('cuts a label longer than 16 characters and keeps the full name in aria-label', () => {
    render(page(mixed));
    const long = chip('Alquiler y cargos');
    expect(long).toHaveTextContent('Alquiler y cargo…');
    expect(long).not.toHaveTextContent('Alquiler y cargos');
    expect(chip('Compras')).toHaveTextContent(/^Compras$/);
  });
});
