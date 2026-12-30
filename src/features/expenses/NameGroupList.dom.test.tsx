import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { ExpenseList } from './ExpenseList.tsx';

const TOKEN = 'tSYNTH12345';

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

function entry(
  id: string,
  description: string,
  overrides: Partial<Snapshot['entries'][number]> = {},
): Snapshot['entries'][number] {
  return {
    id,
    date: '2026-12-01 10:00:00.000000',
    description,
    typeTransaction: 'NORMAL',
    status: 'ACTIVE',
    amount: { value: '-10.00', currency: 'EUR' },
    payerUuid: 'mem-a',
    category: 'UNCATEGORIZED',
    categoryCustom: '',
    ...overrides,
  };
}

const TRACER = inline([
  entry('x-1', 'Lorem', { amount: { value: '-30.00', currency: 'EUR' } }),
  entry('x-2', 'Lorem', { date: '2026-11-01 10:00:00.000000' }),
  entry('x-3', 'Ipsum', { amount: { value: '-20.00', currency: 'EUR' } }),
  entry('x-4', 'Sueldo', {
    typeTransaction: 'INCOME',
    amount: { value: '100.00', currency: 'EUR' },
  }),
  entry('x-5', 'Liquidación', { typeTransaction: 'BALANCE' }),
]);

async function toNames(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole('radio', { name: 'Por nombre' }));
}

describe('group by name view (EXP-04)', () => {
  it('shows each taggable name once, expands it read-only and tags the whole name', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={TRACER} token={TOKEN} />);
    await toNames(user);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(screen.queryByText('Sueldo')).toBeNull();
    expect(screen.queryByText('Liquidación')).toBeNull();
    const lorem = items.find((li) => within(li).queryByText('Lorem')) as HTMLElement;
    expect(within(lorem).getByText('2 ×')).toBeInTheDocument();

    const toggle = within(lorem).getByRole('button', { name: 'Lorem' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const nested = within(lorem).getAllByRole('listitem');
    expect(nested).toHaveLength(2);
    for (const li of nested) expect(within(li).queryByRole('button')).toBeNull();

    await user.click(within(lorem).getByRole('button', { name: /Sin categoría.*Lorem/ }));
    expect(screen.getByText('Categoría de «Lorem»')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Solo este' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ocio' }));

    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules.lorem).toBe('std:ocio');
    const after = screen.getAllByRole('listitem');
    expect(within(after[0] as HTMLElement).getByText('Ipsum')).toBeInTheDocument();
    expect(within(after[1] as HTMLElement).getAllByText('Ocio').length).toBeGreaterThan(0);
  });

  it('applies the search to the group view and keeps it when switching back', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={TRACER} token={TOKEN} />);
    await toNames(user);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'lor');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('1 nombre · 40,00 €')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Movimientos' }));
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('lor');
  });

  it('shows Nada coincide when the search leaves no group', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={TRACER} token={TOKEN} />);
    await toNames(user);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'zzz');
    expect(screen.getByText('Nada coincide con tu búsqueda')).toBeInTheDocument();
  });

  it('shows the no-taggable copy when the ledger only has income and settle-up rows', async () => {
    const user = userEvent.setup();
    render(
      <ExpenseList
        ledger={inline([
          entry('x-4', 'Sueldo', { typeTransaction: 'INCOME' }),
          entry('x-5', 'Liquidación', { typeTransaction: 'BALANCE' }),
        ])}
        token={TOKEN}
      />,
    );
    await toNames(user);
    expect(screen.getByText('No hay gastos que etiquetar en este tricount.')).toBeInTheDocument();
  });

  it('shows a fully locked group with a pill that is not a button', async () => {
    const user = userEvent.setup();
    render(
      <ExpenseList
        ledger={inline([
          entry('x-1', 'Bus', { category: 'TRANSPORT' }),
          entry('x-2', 'Bus', { category: 'TRANSPORT' }),
        ])}
        token={TOKEN}
      />,
    );
    await toNames(user);
    const item = screen.getAllByRole('listitem')[0] as HTMLElement;
    expect(within(item).getByText('Transporte')).toBeInTheDocument();
    expect(within(item).queryByRole('button', { name: /Transporte/ })).toBeNull();
  });

  it('renders a markup label as text', async () => {
    const user = userEvent.setup();
    const markup = '<img src=x onerror=alert(1)>';
    const { container } = render(
      <ExpenseList ledger={inline([entry('x-1', markup)])} token={TOKEN} />,
    );
    await toNames(user);
    expect(screen.getByText(markup)).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });
});
