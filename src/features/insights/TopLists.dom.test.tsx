import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { formatEur } from '../../domain/format.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { Shell } from '../shell/Shell.tsx';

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
  name: string,
  value: string,
  category = 'GROCERIES',
  payerUuid = 'mem-a',
): Snapshot['entries'][number] => ({
  id,
  date: `${date} 10:00:00.000000`,
  description: name,
  typeTransaction: 'NORMAL',
  status: 'ACTIVE',
  amount: { value, currency: 'EUR' },
  payerUuid,
  category,
  categoryCustom: '',
});

// Seven GROCERIES expenses in November 2026 with an equal pair (50,00 on two days), plus two rows
// the applied filters leave out: a Lorem under another category and a Lorem before Desde.
const ledger = inline([
  entry('l1', '2026-11-20', 'Lorem', '-90.00'),
  entry('l2', '2026-11-18', 'Alquiler', '-80.00'),
  entry('l3', '2026-11-17', 'Super', '-70.00'),
  entry('l4', '2026-11-16', 'Cena', '-60.00'),
  entry('l5', '2026-11-10', 'Pan', '-50.00'),
  entry('l6', '2026-11-15', 'Fruta', '-50.00'),
  entry('l7', '2026-11-05', 'Lorem ipsum', '-40.00'),
  entry('x1', '2026-11-01', 'Lorem', '-300.00', 'TRANSPORT'),
  entry('x2', '2026-10-01', 'Lorem', '-25.00'),
]);

// The Resumen filters live in the shared bottom sheet: open it, fill the fields, press Aplicar.
function applyResumenFilters(values: { category?: string; from?: string; to?: string }) {
  fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
  const dialog = screen.getByRole('dialog', { name: 'Filtros' });
  if (values.category !== undefined) {
    fireEvent.change(within(dialog).getByLabelText('Categoría'), {
      target: { value: values.category },
    });
  }
  if (values.from !== undefined) {
    fireEvent.change(within(dialog).getByLabelText('Desde'), { target: { value: values.from } });
  }
  if (values.to !== undefined) {
    fireEvent.change(within(dialog).getByLabelText('Hasta'), { target: { value: values.to } });
  }
  fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
}

function openResumenFiltered() {
  render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
  applyResumenFilters({ category: 'GROCERIES', from: '2026-11-01' });
}

function card(title: string) {
  const section = screen.getByRole('heading', { name: title }).closest('section');
  if (section === null) throw new Error(`no card ${title}`);
  return section;
}

// The label of each row: the first line's name, before the figure.
const labels = (title: string) =>
  within(card(title))
    .getAllByRole('listitem')
    .map((item) => item.querySelector('.truncate')?.textContent);

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

describe('Gastos más grandes (tracer: INS-08, INS-09, D-11)', () => {
  it('lists five rows in amount order, the newer of an equal pair first, and Ver más reveals the rest', () => {
    openResumenFiltered();

    expect(labels(es.biggestTitle)).toEqual(['Lorem', 'Alquiler', 'Super', 'Cena', 'Fruta']);

    fireEvent.click(within(card(es.biggestTitle)).getByRole('button', { name: es.showMore }));
    expect(labels(es.biggestTitle)).toEqual([
      'Lorem',
      'Alquiler',
      'Super',
      'Cena',
      'Fruta',
      'Pan',
      'Lorem ipsum',
    ]);
    fireEvent.click(within(card(es.biggestTitle)).getByRole('button', { name: es.showLess }));
    expect(labels(es.biggestTitle)).toHaveLength(5);
  });

  it('shows the date, the payer and a read-only category pill on the second line', () => {
    openResumenFiltered();
    const first = within(card(es.biggestTitle)).getAllByRole('listitem')[0];
    if (first === undefined) throw new Error('no row');

    expect(first).toHaveTextContent('20 nov');
    expect(first).toHaveTextContent('pagó Persona A');
    expect(first).toHaveTextContent('Compras');
    // The pill is a span inside the row's one button.
    expect(within(first).getAllByRole('button')).toHaveLength(1);
  });

  it('opens Gastos with the name searched and the applied category and dates', () => {
    openResumenFiltered();
    const first = within(card(es.biggestTitle)).getAllByRole('listitem')[0];
    if (first === undefined) throw new Error('no row');

    fireEvent.click(within(first).getByRole('button'));

    expect(screen.getByRole('radio', { name: 'Gastos' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Todos' })).toBeChecked();
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('Lorem');
    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    expect(screen.getByLabelText('Categoría')).toHaveValue('GROCERIES');
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-11-01');
    // The substring match lists 'Lorem ipsum' too; the other category and the earlier month stay out.
    const names = screen.queryAllByText(/^Lorem( ipsum)?$/).map((node) => node.textContent);
    expect(names).toEqual(['Lorem', 'Lorem ipsum']);
  });
});

// jest-dom collapses whitespace runs, the non-breaking spaces of es-ES included.
const ws = (text: string) => text.replace(/\s+/g, ' ');

const rowsOf = (title: string) => within(card(title)).getAllByRole('listitem');

// September 100, October 300 and November 200 are full months (average 200); December is running.
const monthsLedger = inline([
  entry('m1', '2026-09-10', 'Alfa', '-100.00', 'GROCERIES'),
  entry('m2', '2026-10-10', 'Beta', '-300.00', 'GROCERIES'),
  entry('m3', '2026-11-10', 'Gamma', '-200.00', 'TRANSPORT'),
  entry('m4', '2026-12-02', 'Delta', '-900.00', 'GROCERIES'),
]);

function openResumen(withLedger: Ledger) {
  render(<Shell ledger={withLedger} token={TOKEN} today={TODAY} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
}

describe('Meses con más gasto (INS-08, D-13)', () => {
  it('ranks the full months with the gap from the average and never lists the running month', () => {
    openResumen(monthsLedger);

    const items = rowsOf(es.topMonthsTitle);
    expect(items.map((item) => ws(item.textContent ?? ''))).toEqual([
      ws(`octubre 2026${formatEur(30000)}${es.aboveAverage(formatEur(10000))}`),
      ws(`noviembre 2026${formatEur(20000)}${es.equalAverage}`),
      ws(`septiembre 2026${formatEur(10000)}${es.belowAverage(formatEur(10000))}`),
    ]);
    expect(card(es.topMonthsTitle)).not.toHaveTextContent('diciembre');
    expect(within(card(es.topMonthsTitle)).queryByRole('button', { name: es.showMore })).toBeNull();
  });

  it('says there is no full month yet when the range has none', () => {
    openResumen(inline([entry('d1', '2026-12-02', 'Delta', '-900.00')]));

    expect(within(card(es.topMonthsTitle)).getByText(es.noFullMonthInRange)).toBeInTheDocument();
    expect(within(card(es.topMonthsTitle)).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('opens Gastos for the month with the applied category', () => {
    openResumen(monthsLedger);
    applyResumenFilters({ category: 'GROCERIES' });

    const october = rowsOf(es.topMonthsTitle)[0];
    if (october === undefined) throw new Error('no row');
    fireEvent.click(within(october).getByRole('button'));

    expect(screen.getByRole('radio', { name: 'Todos' })).toBeChecked();
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    expect(screen.getByLabelText('Categoría')).toHaveValue('GROCERIES');
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-10-01');
    expect(screen.getByLabelText('Hasta')).toHaveValue('2026-10-31');
    expect(screen.queryAllByText(/^(Alfa|Beta|Gamma|Delta)$/).map((n) => n.textContent)).toEqual([
      'Beta',
    ]);
  });

  it('opens exactly the month inside an applied range that covers it', () => {
    openResumen(monthsLedger);
    applyResumenFilters({ from: '2026-09-01', to: '2026-10-31' });

    // September and October are full inside the range; November is off the axis. A month a bound
    // cuts is not full, so it never ranks (the narrowing itself is pinned in the domain tests).
    const items = rowsOf(es.topMonthsTitle);
    expect(items).toHaveLength(2);
    const october = items[0];
    if (october === undefined) throw new Error('no row');
    expect(october).toHaveTextContent('octubre 2026');
    fireEvent.click(within(october).getByRole('button'));

    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-10-01');
    expect(screen.getByLabelText('Hasta')).toHaveValue('2026-10-31');
  });
});

const named = (id: string, name: string, value: string, date = '2026-11-10') =>
  entry(id, date, name, value);

describe('Nombres con más gasto (INS-08, INS-09)', () => {
  it('groups spellings of one name, keeps an emoji variant apart and shows count and total', () => {
    openResumen(
      inline([
        named('n1', 'Café', '-10.00'),
        named('n2', 'Café', '-10.00'),
        named('n3', 'cafe', '-10.00'),
        named('n4', 'CAFE', '-10.00'),
        named('n5', 'Café ☕', '-100.00'),
      ]),
    );

    const items = rowsOf(es.topNamesTitle);
    expect(items.map((item) => ws(item.textContent ?? ''))).toEqual([
      ws(`Café ☕${es.timesTotal(1, formatEur(10000))}`),
      ws(`Café${es.timesTotal(4, formatEur(4000))}`),
    ]);
  });

  it('opens Gastos searched by the label, which may list more rows than the row count', () => {
    openResumen(
      inline([
        named('n1', 'Super', '-50.00'),
        named('n2', 'Super Mercado', '-20.00'),
        named('n3', 'Bar', '-5.00'),
      ]),
    );

    const superRow = rowsOf(es.topNamesTitle)[0];
    if (superRow === undefined) throw new Error('no row');
    expect(superRow).toHaveTextContent('Super');
    expect(ws(superRow.textContent ?? '')).toContain(ws(es.timesTotal(1, formatEur(5000))));
    fireEvent.click(within(superRow).getByRole('button'));

    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('Super');
    const listed = screen
      .queryAllByText(/^(Super|Super Mercado|Bar)$/)
      .map((node) => node.textContent)
      .sort();
    expect(listed).toEqual(['Super', 'Super Mercado']);
  });

  it('shows no Ver más with five rows and one with six, never more than ten', () => {
    const names = (count: number) =>
      inline(
        Array.from({ length: count }, (_, i) =>
          named(`k${i}`, `Nombre ${String.fromCharCode(65 + i)}`, `-${10 + i}.00`),
        ),
      );
    const five = render(<Shell ledger={names(5)} token={TOKEN} today={TODAY} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
    expect(rowsOf(es.topNamesTitle)).toHaveLength(5);
    expect(within(card(es.topNamesTitle)).queryByRole('button', { name: es.showMore })).toBeNull();
    five.unmount();

    openResumen(names(12));
    expect(rowsOf(es.topNamesTitle)).toHaveLength(5);
    fireEvent.click(within(card(es.topNamesTitle)).getByRole('button', { name: es.showMore }));
    expect(rowsOf(es.topNamesTitle)).toHaveLength(10);
  });
});

describe('card order (D-07)', () => {
  it('lists the six cards in order', () => {
    openResumen(monthsLedger);
    const titles = [
      es.monthlyTitle,
      es.categoryTitle,
      es.payerTitle,
      es.topMonthsTitle,
      es.topNamesTitle,
      es.biggestTitle,
    ];
    const seen = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent)
      .filter((text) => titles.includes(text ?? ''));
    expect(seen).toEqual(titles);
  });
});
