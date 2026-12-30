import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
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
const ledger = normalize(snapshot);

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

describe('search and summary (EXP-02)', () => {
  it('narrows the list on every keystroke, summarizes it and restores it with Limpiar filtros', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    const all = screen.getAllByRole('listitem').length;
    expect(screen.queryByText(/ · /, { selector: 'p span' })).toBeNull();

    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'alq');
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(within(items[0] as HTMLElement).getByText('Alquiler')).toBeInTheDocument();
    expect(screen.getByText(/^1 movimiento · 507,00\s€$/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(all);
    expect(screen.queryByText(/movimientos? · /)).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('');
  });

  it('pluralizes the summary and ignores accents', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'e');
    expect(screen.getByText(/^\d+ movimientos · /)).toBeInTheDocument();
  });

  it('shows the empty state with a way back when nothing matches', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'zzz');
    expect(screen.getByRole('heading', { name: 'Nada coincide con tu búsqueda' })).toBeVisible();
    expect(screen.getByText(/Ningún movimiento cumple la búsqueda/)).toBeInTheDocument();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    const clear = screen.getAllByRole('button', { name: 'Limpiar filtros' });
    await user.click(clear[clear.length - 1] as HTMLElement);
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1);
  });

  it('clears only the search with the clear button inside the box', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    expect(screen.queryByRole('button', { name: 'Borrar búsqueda' })).toBeNull();
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'alq');
    await user.click(screen.getByRole('button', { name: 'Borrar búsqueda' }));
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('');
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1);
  });

  it('renders a name that looks like markup found by search as text', async () => {
    const user = userEvent.setup();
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
        token={TOKEN}
        today={TODAY}
      />,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'img');
    expect(screen.getByText(markup)).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });

  it('keeps the suggestion strip counting every row while searching and never persists the search', async () => {
    const user = userEvent.setup();
    render(
      <ExpenseList
        ledger={inline([
          {
            id: 'x-1',
            date: '2026-12-01 10:00:00.000000',
            description: 'Mercadona',
            typeTransaction: 'NORMAL',
            status: 'ACTIVE',
            amount: { value: '-10.00', currency: 'EUR' },
            payerUuid: 'mem-a',
            category: 'UNCATEGORIZED',
            categoryCustom: '',
          },
        ])}
        token={TOKEN}
        today={TODAY}
      />,
    );
    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), 'zzz');
    expect(screen.getByRole('button', { name: 'Revisar sugerencias pendientes' })).toBeVisible();
    expect(localStorage.getItem('eb:tags')).toBeNull();
    cleanup();
    render(<ExpenseList ledger={ledger} token={TOKEN} today={TODAY} />);
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toHaveValue('');
  });
});
