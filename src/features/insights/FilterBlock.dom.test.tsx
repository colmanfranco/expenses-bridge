import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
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
});

const ledger = inline([
  entry('a1', '2026-10-05', '-40.00', 'GROCERIES'),
  entry('a2', '2026-11-10', '-100.00', 'TRANSPORT'),
  entry('a3', '2026-12-02', '-25.50', 'GROCERIES'),
]);

const tile = (label: string) => {
  const element = screen.getByText(label).parentElement;
  if (element === null) throw new Error(`no tile for ${label}`);
  return within(element);
};

const chart = (months: number) =>
  screen.queryByRole('img', { name: new RegExp(`^Gasto por mes: ${months} meses?, `) });

function openSummary() {
  fireEvent.click(screen.getByRole('radio', { name: 'Resumen' }));
}

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

describe('Resumen filters: draft until Aplicar (tracer: INS-04, D-05, U1)', () => {
  it('changes no figure while the draft is edited, and narrows them all on Aplicar', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(chart(3)).not.toBeNull();

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'GROCERIES' } });
    expect(tile('Total').getByText('165,50 €')).toBeInTheDocument();
    expect(chart(3)).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(tile('Total').getByText('25,50 €')).toBeInTheDocument();
    expect(tile('Total').getByText('1 gasto')).toBeInTheDocument();
    expect(chart(2)).not.toBeNull();
    expect(chart(3)).toBeNull();
  });

  it('applies on Enter inside the form', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'TRANSPORT' } });
    const form = screen.getByRole('group', { name: 'Filtros del resumen' }).closest('form');
    if (form === null) throw new Error('no form');
    fireEvent.submit(form);
    expect(tile('Total').getByText('100,00 €')).toBeInTheDocument();
  });

  it('keeps the draft and the applied filters across a tab switch', () => {
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'GROCERIES' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-31' } });

    fireEvent.click(screen.getByRole('radio', { name: 'Gastos' }));
    openSummary();

    expect(screen.getByLabelText('Desde')).toHaveValue('2026-11-01');
    expect(screen.getByLabelText('Hasta')).toHaveValue('2026-12-31');
    expect(screen.getByLabelText('Categoría')).toHaveValue('GROCERIES');
    expect(tile('Total').getByText('25,50 €')).toBeInTheDocument();
  });

  it('persists no new localStorage key after Aplicar and a tab switch (D-06)', () => {
    const before = Object.keys(localStorage);
    render(<Shell ledger={ledger} token={TOKEN} today={TODAY} />);
    openSummary();
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'GROCERIES' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Gastos' }));
    openSummary();
    expect(Object.keys(localStorage)).toEqual(before);
  });
});
