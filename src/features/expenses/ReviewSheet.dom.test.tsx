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
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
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
  date: string,
  category = 'UNCATEGORIZED',
): Snapshot['entries'][number] {
  return {
    id,
    date,
    description,
    typeTransaction: 'NORMAL',
    status: 'ACTIVE',
    amount: { value: '-10.00', currency: 'EUR' },
    payerUuid: 'mem-a',
    category,
    categoryCustom: '',
  };
}

// Mercadona x2 (Supermercado), Taxi x1 (Transporte), Lorem (no keyword), Bolt (Tricount Ocio, locked).
const ledger = inline([
  entry('x-1', 'Mercadona', '2026-12-05 10:00:00.000000'),
  entry('x-2', 'Mercadona', '2026-12-04 10:00:00.000000'),
  entry('x-3', 'Taxi', '2026-12-03 10:00:00.000000'),
  entry('x-4', 'Lorem', '2026-12-02 10:00:00.000000'),
  entry('x-5', 'Bolt', '2026-12-01 10:00:00.000000', 'ENTERTAINMENT'),
]);

function rowNamed(name: string): HTMLElement {
  const item = screen
    .getAllByRole('listitem')
    .find((li) => within(li).queryAllByText(name).length > 0 && li.querySelector('[data-cat]'));
  if (!item) throw new Error(`no row named ${name}`);
  return item;
}

async function openReview(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Revisar sugerencias pendientes' }));
  return screen.getByRole('dialog', { name: 'Revisar sugerencias' });
}

describe('ReviewSheet tracer (CAT-06, D-12)', () => {
  it('counts pending names, lists them by category and confirms them as name rules in one action', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} token={TOKEN} />);

    const strip = screen.getByRole('button', { name: 'Revisar sugerencias pendientes' });
    expect(strip).toHaveTextContent('2 sugerencias pendientes · Revisar');

    const dialog = await openReview(user);
    const headings = within(dialog)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['Transporte1 nombre', 'Supermercado1 nombre']);
    expect(within(dialog).getByRole('checkbox', { name: /Mercadona/ })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Taxi/ })).toBeChecked();
    expect(within(dialog).getByText(/^2 × · 20,00\s€$/)).toBeInTheDocument();
    expect(within(dialog).getByText('2 de 2 seleccionadas')).toBeInTheDocument();
    // Nothing is written before the explicit confirm.
    expect(useTagsStore.getState().byToken[TOKEN]).toBeUndefined();

    await user.click(within(dialog).getByRole('button', { name: 'Confirmar seleccionadas' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules).toEqual({
      mercadona: 'std:supermercado',
      taxi: 'std:transporte',
    });
    expect(screen.queryByRole('button', { name: 'Revisar sugerencias pendientes' })).toBeNull();

    const pill = within(rowNamed('Mercadona')).getAllByText('Supermercado')[0]
      ?.parentElement as HTMLElement;
    expect(pill).toHaveClass('bg-(--cat)');
    expect(pill).not.toHaveClass('border-dashed');

    // The Tricount-locked row is untouched.
    const locked = within(rowNamed('Bolt')).getByText('Ocio').parentElement as HTMLElement;
    expect(locked).toHaveTextContent('desde Tricount');
    expect(Object.hasOwn(useTagsStore.getState().byToken[TOKEN]?.nameRules ?? {}, 'bolt')).toBe(
      false,
    );
  });
});
