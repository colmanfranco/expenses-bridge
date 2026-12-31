import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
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

function openResumenFiltered() {
  render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
  fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'GROCERIES' } });
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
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
