import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { amountStops } from '../../domain/amount.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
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
  value: string,
  category: string,
  payerUuid = 'mem-a',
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

const ledger = inline([
  entry('a1', '2026-10-05', '-40.00', 'GROCERIES'),
  entry('a2', '2026-11-10', '-100.00', 'TRANSPORT', 'mem-b'),
  entry('a3', '2026-12-02', '-25.50', 'GROCERIES'),
]);

// The slider ladder of that ledger: 25 € .. 100 €.
const stops = amountStops(2550, 10000);

const tile = (label: string) => {
  const element = screen.getByText(label).parentElement;
  if (element === null) throw new Error(`no tile for ${label}`);
  return within(element);
};

const payerCard = () => {
  const section = screen.getByRole('heading', { name: 'Pagado por' }).closest('section');
  if (section === null) throw new Error('no payer card');
  return within(section);
};

function openSummary() {
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
}

function openSheet() {
  fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
  return screen.getByRole('dialog', { name: 'Filtros' });
}

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

describe('Resumen filter button and sheet (tracer: INS-04, D-01, D-03, D-05, D-06)', () => {
  it('shows the Total tile with a Filtros button beside it and no form until it is pressed', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Desde')).toBeNull();

    openSheet();
    expect(screen.getByLabelText('Desde')).toBeInTheDocument();
  });

  it('changes no figure while the sheet is edited, and narrows them all on Aplicar', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    const dialog = openSheet();
    fireEvent.change(within(dialog).getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    fireEvent.change(within(dialog).getByLabelText('Categoría'), {
      target: { value: 'GROCERIES' },
    });
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(tile('Total').getByText('25,50 €')).toBeInTheDocument();
    expect(tile('Total').getByText('1 gasto')).toBeInTheDocument();
    expect(payerCard().getByText(/25,50 €/)).toBeInTheDocument();
    expect(payerCard().queryByText(/Persona B/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Filtros (2)' })).toBeInTheDocument();
  });

  it('filters every figure by the amount range (D-06)', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    const dialog = openSheet();
    // The first stop above 40 €: only the 100 € expense is in range.
    const index = stops.findIndex((stop) => stop > 4000);
    fireEvent.change(within(dialog).getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: String(index) },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));

    expect(tile('Total').getByText('100,00 €')).toBeInTheDocument();
    expect(tile('Total').getByText('1 gasto')).toBeInTheDocument();
    expect(payerCard().getByText(/Persona B/)).toBeInTheDocument();
    expect(payerCard().queryByText(/Persona A/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();
  });

  it('throws the draft away on Cerrar and reopens on the applied values (D-03)', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    let dialog = openSheet();
    fireEvent.change(within(dialog).getByLabelText('Categoría'), {
      target: { value: 'GROCERIES' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));

    dialog = openSheet();
    fireEvent.change(within(dialog).getByLabelText('Categoría'), {
      target: { value: 'TRANSPORT' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(tile('Total').getByText('65,50 €')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();
    dialog = openSheet();
    expect(within(dialog).getByLabelText('Categoría')).toHaveValue('GROCERIES');
  });
});
