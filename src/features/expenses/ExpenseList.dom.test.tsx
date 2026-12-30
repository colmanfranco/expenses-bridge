import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { ExpenseList } from './ExpenseList.tsx';

afterEach(cleanup);

const snapshot = snapshotSchema.parse(syntheticSnapshot);
const ledger = normalize(snapshot);

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

function rowNamed(name: string): HTMLElement {
  const item = screen
    .getAllByRole('listitem')
    .find((li) => within(li).queryAllByText(name).length > 0);
  if (!item) throw new Error(`no row named ${name}`);
  return item;
}

describe('ExpenseList', () => {
  it('shows month headings newest first with the month total', () => {
    render(<ExpenseList ledger={ledger} />);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['diciembre 2026 · 535,50\u00a0€', 'noviembre 2026 · 395,00\u00a0€']);
  });

  it('switches to one flat list by amount with Importe and back with Fecha', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} />);
    // queryBy + not.toBeNull keeps the failure message on one line, which RED-evidence parsing needs.
    const date = screen.queryByRole('button', { name: 'Fecha' }) as HTMLElement;
    expect(date).not.toBeNull();
    const amount = screen.queryByRole('button', { name: 'Importe' }) as HTMLElement;
    expect(amount).not.toBeNull();
    expect(date).toHaveAttribute('aria-pressed', 'true');
    expect(amount).toHaveAttribute('aria-pressed', 'false');

    await user.click(amount);
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    expect(amount).toHaveAttribute('aria-pressed', 'true');
    expect(date).toHaveAttribute('aria-pressed', 'false');
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(ledger.rows.length);
    expect(within(rows[0] as HTMLElement).getByText('Alquiler')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText('Supermercado')).toBeInTheDocument();
    // The income row (a negative amount in the money-out convention) sorts last.
    expect(within(rows.at(-1) as HTMLElement).getByText('Nómina compartida')).toBeInTheDocument();

    await user.click(date);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    expect(date).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the name in bold with the date and payer underneath', () => {
    render(<ExpenseList ledger={ledger} />);
    const row = rowNamed('Alquiler');
    expect(within(row).getByText('Alquiler')).toHaveClass('font-bold');
    expect(within(row).getByText('1 dic · pagó Persona B')).toBeInTheDocument();
    expect(within(row).getByText(/^507,00\s€$/)).toBeInTheDocument();
  });

  it('greys income, settle-up and not-counted rows and badges them', () => {
    render(<ExpenseList ledger={ledger} />);

    const income = rowNamed('Nómina compartida');
    expect(income).toHaveClass('opacity-60');
    expect(within(income).getByText('Ingreso')).toBeInTheDocument();

    const transfer = rowNamed('Liquidación');
    expect(transfer).toHaveClass('opacity-60');
    expect(within(transfer).getAllByText('Liquidación')).toHaveLength(2);

    const settled = rowNamed('Gasto saldado');
    expect(settled).toHaveClass('opacity-60');
    expect(within(settled).getByText('No cuenta')).toBeInTheDocument();

    const foreign = rowNamed('Compra en dólares');
    expect(within(foreign).getByText('No cuenta')).toBeInTheDocument();

    const normal = rowNamed('Alquiler');
    expect(normal).not.toHaveClass('opacity-60');
    expect(within(normal).queryByText('No cuenta')).toBeNull();
  });

  it('renders a description that looks like markup as visible text', () => {
    const markup = '<img src=x onerror=alert(1)>';
    const { container } = render(
      <ExpenseList
        ledger={inline([
          {
            id: 'x-1',
            date: '2026-12-01 10:00:00.000000',
            description: markup,
            typeTransaction: 'NORMAL',
            status: 'ACTIVE',
            amount: { value: '-10.00', currency: 'EUR' },
            payerUuid: 'mem-a',
            category: 'UNCATEGORIZED',
            categoryCustom: '',
          },
        ])}
      />,
    );
    expect(screen.getByText(markup)).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });

  it('shows the empty state for a tricount without entries', () => {
    render(<ExpenseList ledger={inline([])} />);
    expect(screen.getByText('No hay movimientos en este tricount.')).toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
  });
});
