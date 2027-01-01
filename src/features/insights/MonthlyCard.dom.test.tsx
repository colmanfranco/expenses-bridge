import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { formatAxisEur } from '../../domain/format.ts';
import type { InsightFilters } from '../../domain/insights.ts';
import { EMPTY_INSIGHT_FILTERS } from '../../domain/insights.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { stubChartSize } from '../../test-utils/chartSize.ts';
import { InsightsPage } from './InsightsPage.tsx';

stubChartSize(343, 432);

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

const card = () => {
  const found = screen.getByRole('heading', { name: 'Gasto por mes' }).closest('section');
  if (found === null) throw new Error('no monthly card');
  return found;
};

const barsOf = (month: string) =>
  [...card().querySelectorAll('rect[data-month]')].filter(
    (rect) => rect.getAttribute('data-month') === month,
  );

// The amount labels Recharts draws at the bar ends (LabelList).
const labels = () => [...card().querySelectorAll('text[data-bar-label]')];

// jest-dom collapses whitespace runs, the non-breaking spaces of es-ES included.
const ws = (text: string) => text.replace(/\s+/g, ' ');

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

const twoYears = inline([
  entry('p1', '2025-03-05', '-50.00', 'GROCERIES'),
  entry('p2', '2025-07-05', '-80.00', 'GROCERIES'),
  entry('q1', '2026-10-05', '-40.00', 'GROCERIES'),
  entry('q2', '2026-11-05', '-30.00', 'TRANSPORT'),
  entry('q3', '2026-12-02', '-25.50', 'GROCERIES'),
]);

describe('the year chart (D-11, D-12)', () => {
  it('draws the 12 months of the year top to bottom, Ene first', () => {
    render(page(threeMonths));
    const ticks = [...card().querySelectorAll('.recharts-cartesian-axis-tick-value')];
    expect(ticks.map((tick) => tick.textContent)).toEqual([
      'ene',
      'feb',
      'mar',
      'abr',
      'may',
      'jun',
      'jul',
      'ago',
      'sept',
      'oct',
      'nov',
      'dic',
    ]);
  });

  it('draws one-colour bars that carry their year and no category colours or legend', () => {
    const { container } = render(page(threeMonths));
    const bars = card().querySelectorAll('rect[data-year="2026"]');
    expect(bars).toHaveLength(3);
    for (const bar of bars) expect(bar).toHaveClass('fill-year-a');
    expect(container.querySelectorAll('rect[data-cat]')).toHaveLength(0);
    expect(screen.queryByRole('group', { name: 'Categorías visibles' })).toBeNull();
    expect(screen.queryByLabelText('Desglose de un mes')).toBeNull();
  });

  it('draws longer bars for bigger months', () => {
    render(page(threeMonths));
    const width = (month: string) => Number(barsOf(month)[0]?.getAttribute('width'));
    expect(width('2026-10')).toBeGreaterThan(width('2026-12'));
    expect(width('2026-12')).toBeGreaterThan(0);
  });

  it('labels each bar end with whole euros in text-base and leaves zero months unlabelled (D-15)', () => {
    render(page(threeMonths));
    const texts = labels().map((label) => ws(label.textContent ?? ''));
    expect(texts).toEqual([
      ws(formatAxisEur(4000)),
      ws(formatAxisEur(3000)),
      ws(formatAxisEur(2550)),
    ]);
    for (const label of labels()) expect(label).toHaveClass('text-base');
  });

  it('draws no bar for a month outside Desde / Hasta', () => {
    render(
      page(threeMonths, { ...EMPTY_INSIGHT_FILTERS, period: { from: '2026-11-01', to: null } }),
    );
    expect(barsOf('2026-10')).toHaveLength(0);
    expect(barsOf('2026-11')).toHaveLength(1);
  });

  it('replaces the chart with the no-spending copy when nothing counts', () => {
    const empty = inline([
      entry('a', '2026-10-05', '40.00', 'GROCERIES', { typeTransaction: 'INCOME' }),
    ]);
    render(page(empty));
    expect(
      screen.getByText('Todavía no hay gastos que resumir en este tricount.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /^Gasto por mes/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Gasto por mes' })).toBeNull();
  });
});

describe('incomplete months (D-14)', () => {
  it('draws the running month at 0.45 opacity and full months at 1, and names the running month', () => {
    render(page(threeMonths));
    for (const rect of barsOf('2026-10')) expect(rect).toHaveAttribute('opacity', '1');
    expect(barsOf('2026-12')).toHaveLength(1);
    for (const rect of barsOf('2026-12')) expect(rect).toHaveAttribute('opacity', '0.45');
    expect(
      screen.getByText(
        'Diciembre está en curso. Los meses tenues no cuentan en el promedio ni en la mediana.',
      ),
    ).toBeInTheDocument();
  });

  it('fades and names each month the Desde bound cuts, in month order', () => {
    render(
      page(threeMonths, { ...EMPTY_INSIGHT_FILTERS, period: { from: '2026-11-10', to: null } }),
    );
    for (const rect of barsOf('2026-11')) expect(rect).toHaveAttribute('opacity', '0.45');
    expect(
      screen.getByText(
        'Noviembre queda recortado por las fechas elegidas. Diciembre está en curso. Los meses tenues no cuentan en el promedio ni en la mediana.',
      ),
    ).toBeInTheDocument();
  });

  it('shows no caption when every drawn month is full', () => {
    render(
      page(threeMonths, { ...EMPTY_INSIGHT_FILTERS, period: { from: null, to: '2026-11-30' } }),
    );
    for (const rect of card().querySelectorAll('rect[data-month]')) {
      expect(rect).toHaveAttribute('opacity', '1');
    }
    expect(screen.queryByText(/Los meses tenues/)).toBeNull();
  });
});

describe('the year stepper (D-13)', () => {
  const stepper = () => ({
    prev: within(card()).getByRole('button', { name: es.prevYear }),
    next: within(card()).getByRole('button', { name: es.nextYear }),
  });

  it('opens on the current year and steps only between years with data', () => {
    render(page(twoYears));
    expect(within(card()).getByText('2026')).toBeInTheDocument();
    expect(stepper().next).toBeDisabled();

    fireEvent.click(stepper().prev);
    expect(within(card()).getByText('2025')).toBeInTheDocument();
    expect(card().querySelectorAll('rect[data-year="2025"]')).toHaveLength(2);
    expect(stepper().prev).toBeDisabled();
    expect(stepper().next).toBeEnabled();
  });

  it('opens on the latest data year when the current year has none', () => {
    render(page(inline([entry('a', '2025-03-05', '-50.00', 'GROCERIES')])));
    expect(within(card()).getByText('2025')).toBeInTheDocument();
    expect(stepper().prev).toBeDisabled();
    expect(stepper().next).toBeDisabled();
  });

  it('leaves the Total tile and the YoY tile unchanged when the year moves (D-16)', () => {
    render(page(twoYears));
    const tile = (label: string) => screen.getByText(label).parentElement?.textContent;
    const before = { total: tile(es.statTotal), yoy: tile(es.statYoY) };
    expect(before.total).toBeTruthy();
    expect(before.yoy).toBeTruthy();

    fireEvent.click(stepper().prev);

    expect({ total: tile(es.statTotal), yoy: tile(es.statYoY) }).toEqual(before);
  });
});

describe('opening the month sheet from a row (D-24)', () => {
  const rowButton = (name: RegExp) => within(card()).getByRole('button', { name });

  it('opens the month on a click of its row', () => {
    render(page(threeMonths));
    fireEvent.click(rowButton(/^noviembre 2026: /));
    expect(screen.getByRole('dialog', { name: 'noviembre 2026' })).toBeInTheDocument();
  });

  it('opens the month on Enter and on Space from the keyboard', () => {
    render(page(threeMonths));
    const october = rowButton(/^octubre 2026: /);
    expect(october).toHaveAttribute('tabindex', '0');
    october.focus();
    fireEvent.keyDown(october, { key: 'Enter' });
    expect(screen.getByRole('dialog', { name: 'octubre 2026' })).toBeInTheDocument();
    cleanup();

    render(page(threeMonths));
    fireEvent.keyDown(rowButton(/^noviembre 2026: /), { key: ' ' });
    expect(screen.getByRole('dialog', { name: 'noviembre 2026' })).toBeInTheDocument();
  });

  it('names the running row en curso and gives an empty axis month a button with its zero', () => {
    render(page(threeMonths));
    expect(rowButton(/^diciembre 2026: .*, en curso$/)).toBeInTheDocument();
  });

  it('gives a month off the axis no button', () => {
    render(page(threeMonths));
    expect(within(card()).getAllByRole('button', { name: /: / })).toHaveLength(3);
  });

  it('lets the sheet stepper walk the whole axis, not only the year shown', () => {
    render(page(twoYears));
    fireEvent.click(within(card()).getByRole('button', { name: /^octubre 2026: / }));
    // The axis runs from 2025-03 to 2026-12: stepping back from October 2026 crosses the year.
    for (let step = 0; step < 7; step += 1) {
      fireEvent.click(screen.getByRole('button', { name: es.prevMonth }));
    }
    expect(screen.getByRole('dialog', { name: 'marzo 2026' })).toBeInTheDocument();
  });
});

describe('compare year (D-13, D-14, D-15, D-18)', () => {
  const bothYears = inline([
    entry('a', '2025-10-05', '-20.00', 'GROCERIES'),
    entry('b', '2026-10-05', '-40.00', 'GROCERIES'),
    entry('c', '2026-11-05', '-30.00', 'TRANSPORT'),
  ]);
  const threeYears = inline([
    entry('x', '2024-05-05', '-10.00', 'GROCERIES'),
    entry('y', '2025-10-05', '-20.00', 'GROCERIES'),
    entry('z', '2026-10-05', '-40.00', 'GROCERIES'),
  ]);

  const select = () => within(card()).getByLabelText(es.compareWith) as HTMLSelectElement;
  const compareWith = (value: string) => fireEvent.change(select(), { target: { value } });
  const yOf = (selector: string) => Number(card().querySelector(selector)?.getAttribute('y'));

  it('offers — first, then the other data years newest first', () => {
    render(page(threeYears));
    expect(
      within(select())
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([es.compareNone, '2025', '2024']);
    expect(select()).toHaveValue('');
  });

  it('is absent when the tricount has data in only one year', () => {
    render(page(threeMonths));
    expect(within(card()).queryByLabelText(es.compareWith)).toBeNull();
  });

  it('draws a second bar per month in the second colour below the main bar, with a key', () => {
    render(page(bothYears));
    compareWith('2025');

    const compare = card().querySelectorAll('rect[data-year="2025"]');
    expect(compare).toHaveLength(1);
    expect(compare[0]).toHaveClass('fill-year-b');
    expect(card().querySelectorAll('rect[data-year="2026"].fill-year-a')).toHaveLength(2);
    // Same October row: the compare bar sits in the lower half.
    expect(yOf('rect[data-month="2025-10"]')).toBeGreaterThan(yOf('rect[data-month="2026-10"]'));

    const swatch = (tone: string) => card().querySelector(`.bg-year-${tone}`)?.parentElement;
    expect(swatch('a')).toHaveTextContent('2026');
    expect(swatch('b')).toHaveTextContent('2025');
    expect(
      screen.getByRole('group', { name: 'Gasto por mes de 2026 comparado con 2025' }),
    ).toBeInTheDocument();
  });

  it('prints the labels in text-base for one year and in text-sm when comparing', () => {
    render(page(bothYears));
    expect(labels().length).toBe(2);
    for (const label of labels()) expect(label).toHaveClass('text-base');

    compareWith('2025');
    expect(labels().length).toBe(3);
    for (const label of labels()) {
      expect(label).toHaveClass('text-sm');
      expect(label).not.toHaveClass('text-base');
    }
  });

  it('opens the compare month from the compare bar and the main month from the row', () => {
    render(page(bothYears));
    compareWith('2025');
    expect(within(card()).getAllByRole('button', { name: /^octubre 202[56]: / })).toHaveLength(2);

    fireEvent.click(within(card()).getByRole('button', { name: /^octubre 2025: / }));
    expect(screen.getByRole('dialog', { name: 'octubre 2025' })).toBeInTheDocument();
    cleanup();

    render(page(bothYears));
    compareWith('2025');
    fireEvent.click(within(card()).getByRole('button', { name: /^octubre 2026: / }));
    expect(screen.getByRole('dialog', { name: 'octubre 2026' })).toBeInTheDocument();
  });

  it('opens the compare month with the keyboard', () => {
    render(page(bothYears));
    compareWith('2025');
    fireEvent.keyDown(within(card()).getByRole('button', { name: /^octubre 2025: / }), {
      key: 'Enter',
    });
    expect(screen.getByRole('dialog', { name: 'octubre 2025' })).toBeInTheDocument();
  });

  it('drops the compare when the main year steps onto it', () => {
    render(page(bothYears));
    compareWith('2025');
    fireEvent.click(within(card()).getByRole('button', { name: es.prevYear }));
    expect(within(card()).getByText('2025')).toBeInTheDocument();
    expect(select()).toHaveValue('');
    expect(card().querySelectorAll('rect.fill-year-b')).toHaveLength(0);
    expect(
      within(select())
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([es.compareNone, '2026']);
  });

  it('says so when the chosen year has no spending under the filters', () => {
    render(page(bothYears, { ...EMPTY_INSIGHT_FILTERS, period: { from: '2026-01-01', to: null } }));
    fireEvent.click(within(card()).getByRole('button', { name: es.prevYear }));
    expect(within(card()).getByText(es.yearEmpty(2025))).toBeInTheDocument();
    expect(card().querySelectorAll('rect[data-year]')).toHaveLength(0);
  });

  it('marks a compare year without spending next to its key swatch', () => {
    render(page(bothYears, { ...EMPTY_INSIGHT_FILTERS, period: { from: '2026-01-01', to: null } }));
    compareWith('2025');
    expect(card().querySelector('.bg-year-b')?.parentElement).toHaveTextContent(
      `2025 · ${es.compareEmpty}`,
    );
    expect(card().querySelectorAll('rect[data-year="2025"]')).toHaveLength(0);
  });
});
