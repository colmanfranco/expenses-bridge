import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { amountStops, nearestStopIndex } from '../../domain/amount.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { ExpenseList } from './ExpenseList.tsx';

const TOKEN = 'tSYNTH12345';
const TODAY = '2026-12-15';

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

const snapshot = snapshotSchema.parse(syntheticSnapshot);

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

// Upstream amounts are negative for an expense and positive for income.
function entry(
  id: string,
  description: string,
  date: string,
  amount: string,
  typeTransaction = 'NORMAL',
): Snapshot['entries'][number] {
  return {
    id,
    date,
    description,
    typeTransaction,
    status: 'ACTIVE',
    amount: { value: amount, currency: 'EUR' },
    payerUuid: 'mem-a',
    category: 'UNCATEGORIZED',
    categoryCustom: '',
  };
}

// Deliberately not ladder stops at the ends: 5,40 € and 212,30 € must read 5 € and 213 € (D-07).
const ledger = inline([
  entry('a', 'Cafetería', '2026-12-03 10:00:00.000000', '-5.40'),
  entry('b', 'Supermercado', '2026-12-02 10:00:00.000000', '-30.00'),
  entry('c', 'Reforma', '2026-12-01 10:00:00.000000', '-212.30'),
  entry('d', 'Nómina', '2026-12-04 10:00:00.000000', '50.00', 'INCOME'),
]);
// The ladder the component builds for those expenses, 5,40 € and 212,30 € being the extremes.
const stops = amountStops(540, 21230);

function nbsp(text: string): string {
  return text.replace(' ', '\u00a0');
}

async function openFilters(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: /^Filtros/ }));
  return screen.getByRole('dialog', { name: 'Filtros' });
}

function renderAll() {
  render(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
  fireEvent.click(screen.getByRole('radio', { name: 'Todos' }));
}

function indexOf(cents: number): number {
  return nearestStopIndex(stops, cents);
}

describe('amount slider in Gastos (D-06..D-09, D-25)', () => {
  it('shows the whole-tricount ends rounded out to whole euros, not ladder stops (D-07)', async () => {
    const user = userEvent.setup();
    renderAll();
    const dialog = await openFilters(user);
    const group = within(dialog).getByRole('group', { name: 'Importe' });
    const min = within(group).getByRole('slider', { name: 'Importe mínimo' });
    const max = within(group).getByRole('slider', { name: 'Importe máximo' });
    expect(min).toHaveAttribute('aria-valuetext', nbsp('5 €'));
    expect(max).toHaveAttribute('aria-valuetext', nbsp('213 €'));
    expect(group).toHaveTextContent('5 €');
    expect(group).toHaveTextContent('213 €');
    expect(group).not.toHaveTextContent('220 €');
  });

  it('updates the live numbers while dragging, narrows the list on Aplicar and hides income', async () => {
    const user = userEvent.setup();
    renderAll();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    const dialog = await openFilters(user);
    const min = within(dialog).getByRole('slider', { name: 'Importe mínimo' });
    fireEvent.change(min, { target: { value: String(indexOf(2000)) } });
    expect(within(dialog).getByRole('group', { name: 'Importe' })).toHaveTextContent('20 €');
    expect(screen.getAllByRole('listitem')).toHaveLength(4);

    await user.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
    const names = screen.getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(names).toHaveLength(2);
    expect(names.some((text) => text.includes('Supermercado'))).toBe(true);
    expect(names.some((text) => text.includes('Reforma'))).toBe(true);
    expect(screen.queryByText('Nómina')).toBeNull();
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();
  });

  it('is off again with both handles at the ends (D-07)', async () => {
    const user = userEvent.setup();
    renderAll();
    let dialog = await openFilters(user);
    const last = Number(
      within(dialog).getByRole('slider', { name: 'Importe máximo' }).getAttribute('max'),
    );
    fireEvent.change(within(dialog).getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: String(indexOf(2000)) },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();

    dialog = await openFilters(user);
    fireEvent.change(within(dialog).getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: '0' },
    });
    fireEvent.change(within(dialog).getByRole('slider', { name: 'Importe máximo' }), {
      target: { value: String(last) },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
  });

  it('shows the same whole-tricount ends in the single-month sheet', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await user.click(screen.getByRole('button', { name: /^diciembre / }));
    const month = screen.getByRole('dialog', { name: 'diciembre 2026' });
    await user.click(within(month).getByRole('button', { name: /^Filtros/ }));
    const dialog = screen.getByRole('dialog', { name: 'Filtros' });
    expect(within(dialog).getByRole('slider', { name: 'Importe mínimo' })).toHaveAttribute(
      'aria-valuetext',
      nbsp('5 €'),
    );
    expect(within(dialog).getByRole('slider', { name: 'Importe máximo' })).toHaveAttribute(
      'aria-valuetext',
      nbsp('213 €'),
    );
  });
});

describe('amount in the summary and the one-amount ledger (D-04, D-07)', () => {
  it('names the applied range after the category and period parts', async () => {
    const user = userEvent.setup();
    renderAll();
    const dialog = await openFilters(user);
    fireEvent.change(within(dialog).getByLabelText('Categoría'), {
      target: { value: 'UNCATEGORIZED' },
    });
    fireEvent.change(within(dialog).getByLabelText('Desde'), { target: { value: '2026-12-01' } });
    fireEvent.change(within(dialog).getByLabelText('Hasta'), { target: { value: '2026-12-31' } });
    fireEvent.change(within(dialog).getByRole('slider', { name: 'Importe mínimo' }), {
      target: { value: String(indexOf(2000)) },
    });
    fireEvent.change(within(dialog).getByRole('slider', { name: 'Importe máximo' }), {
      target: { value: String(indexOf(15000)) },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
    expect(
      screen.getByText('Sin categoría · del 01/12/2026 al 31/12/2026 · 20–150 €'),
    ).toBeInTheDocument();
  });

  it('shows the amount and a note instead of handles when every expense is the same', async () => {
    const user = userEvent.setup();
    const same = inline([
      entry('a', 'Uno', '2026-12-03 10:00:00.000000', '-12.00'),
      entry('b', 'Dos', '2026-12-02 10:00:00.000000', '-12.00'),
    ]);
    render(<ExpenseList ledger={same} token={TOKEN} today={TODAY} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Todos' }));
    const dialog = await openFilters(user);
    const group = within(dialog).getByRole('group', { name: 'Importe' });
    expect(group).toHaveTextContent('12 €');
    expect(group).toHaveTextContent('Todos los gastos tienen el mismo importe.');
    expect(within(group).queryByRole('slider')).toBeNull();
  });
});
