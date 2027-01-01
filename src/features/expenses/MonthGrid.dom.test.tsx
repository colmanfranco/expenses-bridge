import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { bulkTiming } from '../../data/bulkWrite.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';
import { ExpenseList } from './ExpenseList.tsx';

const TOKEN = 'tSYNTH12345';

beforeEach(() => {
  // The real wait between bulk writes is 1.5 s.
  vi.spyOn(bulkTiming, 'sleep').mockResolvedValue(undefined);
  useTagsStore.setState({ byToken: {} });
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const snapshot = snapshotSchema.parse(syntheticSnapshot);
const synthetic = normalize(snapshot);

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
  amount = '-10.00',
): Snapshot['entries'][number] {
  return {
    id,
    date,
    description,
    typeTransaction: 'NORMAL',
    status: 'ACTIVE',
    amount: { value: amount, currency: 'EUR' },
    payerUuid: 'mem-a',
    category: 'UNCATEGORIZED',
    categoryCustom: '',
  };
}

function stored() {
  const data = useTagsStore.getState().byToken[TOKEN];
  if (!data) throw new Error('no stored tags');
  return data;
}

describe('Por mes view', () => {
  it('opens on the year of today with the month totals of the Todos headers', () => {
    render(<ExpenseList ledger={synthetic} token={TOKEN} today="2026-12-30" />);
    const view = screen.getByRole('group', { name: 'Vista' });
    expect(within(view).getByRole('radio', { name: 'Por mes' })).toBeChecked();
    expect(within(view).getByRole('radio', { name: 'Todos' })).not.toBeChecked();
    expect(screen.getByRole('heading', { level: 2, name: '2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Año anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Año siguiente' })).toBeDisabled();
    const december = screen.getByRole('button', { name: /^diciembre / });
    expect(december).toHaveTextContent(/535,50\s€/);
    expect(screen.getByRole('button', { name: /^noviembre / })).toHaveTextContent(/395,00\s€/);
    expect(screen.getAllByText('Sin gastos')).toHaveLength(10);
    expect(december.parentElement).toHaveClass('grid-cols-3');
  });

  it('falls back to the latest year with rows when today has none', () => {
    render(<ExpenseList ledger={synthetic} token={TOKEN} today="2027-03-01" />);
    expect(screen.getByRole('heading', { level: 2, name: '2026' })).toBeInTheDocument();
  });

  it('moves only between years with rows and disables the arrows at the ends', async () => {
    const user = userEvent.setup();
    const ledger = inline([
      entry('a', 'Lorem', '2024-09-22 10:00:00.000000'),
      entry('b', 'Ipsum', '2026-12-02 10:00:00.000000'),
      entry('c', 'Dolor', '2026-11-15 10:00:00.000000'),
    ]);
    render(<ExpenseList ledger={ledger} token={TOKEN} today="2026-12-30" />);
    expect(screen.getByRole('heading', { level: 2, name: '2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Año siguiente' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Año anterior' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Año anterior' }));
    expect(screen.getByRole('heading', { level: 2, name: '2024' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Año anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Año siguiente' })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^septiembre / })).toHaveTextContent(/10,00\s€/);

    await user.click(screen.getByRole('button', { name: 'Año siguiente' }));
    expect(screen.getByRole('heading', { level: 2, name: '2026' })).toBeInTheDocument();
  });

  it('shows a month without rows dimmed and not as a button', () => {
    render(<ExpenseList ledger={synthetic} token={TOKEN} today="2026-12-30" />);
    expect(screen.queryByRole('button', { name: /^enero/ })).toBeNull();
    const tile = screen.getByText('enero').closest('.opacity-60');
    expect(tile).not.toBeNull();
    expect(tile).toHaveTextContent('Sin gastos');
  });
});

describe('view switch', () => {
  it('keeps the suggestion strip above the switch and switches between Por mes and Todos', async () => {
    const user = userEvent.setup();
    const ledger = inline([entry('x-1', 'Mercadona', '2026-12-05 10:00:00.000000')]);
    render(<ExpenseList ledger={ledger} token={TOKEN} today="2026-12-30" />);
    const above = () => {
      const strip = screen.getByRole('button', { name: 'Revisar sugerencias pendientes' });
      const view = screen.getByRole('group', { name: 'Vista' });
      expect(strip.compareDocumentPosition(view) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    };
    above();

    await user.click(screen.getByRole('radio', { name: 'Todos' }));
    above();
    expect(screen.getByRole('searchbox', { name: 'Buscar por nombre' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Ordenar por' })).toBeNull();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings[0]).toMatch(/^diciembre 2026 · /);

    await user.click(screen.getByRole('radio', { name: 'Por mes' }));
    expect(screen.getByRole('heading', { level: 2, name: '2026' })).toBeInTheDocument();
  });
});

describe('month sheet', () => {
  const monthEntries = [
    entry('x-1', 'Lorem', '2026-12-03 10:00:00.000000'),
    entry('x-2', 'Lorem', '2026-12-02 10:00:00.000000'),
    entry('x-3', 'Ipsum', '2026-12-01 10:00:00.000000'),
    entry('x-4', 'Dolor', '2026-11-15 10:00:00.000000'),
  ];
  const ledger = inline(monthEntries);

  async function openDecember(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
    await user.click(screen.getByRole('button', { name: /^diciembre / }));
    return screen.getByRole('dialog', { name: 'diciembre 2026' });
  }

  it('lists only that month with search and filters, newest first, without period or sort', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} token={TOKEN} today="2026-12-30" />);
    const dialog = await openDecember(user);
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(3);
    expect(within(dialog).queryByText('Dolor')).toBeNull();
    expect(within(dialog).getAllByRole('heading')).toHaveLength(1);
    expect(within(dialog).getByRole('searchbox')).toBeInTheDocument();
    expect(within(dialog).queryByRole('group', { name: 'Ordenar por' })).toBeNull();
    const days = within(dialog)
      .getAllByRole('listitem')
      .map((li) => /\d+ dic/.exec(li.textContent ?? '')?.[0]);
    expect(days).toEqual(['3 dic', '2 dic', '1 dic']);

    await user.click(within(dialog).getByRole('button', { name: /^Filtros/ }));
    expect(within(dialog).getByLabelText('Categoría')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Pagó')).toBeNull();
    expect(within(dialog).queryByLabelText('Desde')).toBeNull();
    // The filter sheet is a second dialog above the month sheet: close it before using the list.
    await user.click(
      within(screen.getByRole('dialog', { name: 'Filtros' })).getByRole('button', {
        name: 'Cerrar',
      }),
    );
    expect(screen.queryByRole('dialog', { name: 'Filtros' })).toBeNull();

    await user.type(within(dialog).getByRole('searchbox'), 'ips');
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(1);

    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog', { name: 'diciembre 2026' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: '2026' })).toBeInTheDocument();
  });

  it('tags from the sheet with Todos, Nueva categoría and Solo este while it stays open', async () => {
    const user = userEvent.setup();
    const entries = [...monthEntries, entry('x-5', 'Sit', '2026-12-04 10:00:00.000000')];
    const seed: Snapshot = {
      ...snapshot,
      entries,
      diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
    };
    const api = installTricountApi({ snapshot: seed });
    renderApp(seed);
    await user.click(await screen.findByRole('button', { name: /^diciembre / }));
    const dialog = screen.getByRole('dialog', { name: 'diciembre 2026' });

    // Todos: a chip selects, Guardar writes both Lorem expenses in a progress sheet.
    const lorem = () =>
      within(dialog).getAllByRole('button', { name: /Cambiar categoría de Lorem$/ });
    await user.click(lorem()[0] as HTMLElement);
    const sheet = screen.getByRole('dialog', { name: 'Categoría de «Lorem»' });
    expect(within(sheet).getByRole('radio', { name: 'Todos "Lorem" (2)' })).toBeChecked();
    await user.click(within(sheet).getByRole('button', { name: 'Comida y bebida' }));
    await user.click(within(sheet).getByRole('button', { name: 'Guardar' }));
    const progress = await screen.findByRole('dialog', {
      name: 'Categoría de «Lorem» en Tricount',
    });
    expect(await within(progress).findByText('2 guardados')).toBeInTheDocument();
    const closeButtons = within(progress).getAllByRole('button', { name: 'Cerrar' });
    await user.click(closeButtons[closeButtons.length - 1] as HTMLElement);
    expect(api.puts.map((put) => put.entryId).sort()).toEqual(['x-1', 'x-2']);
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules ?? {}).toEqual({});
    expect(screen.getByRole('dialog', { name: 'diciembre 2026' })).toBeInTheDocument();
    expect(within(dialog).getAllByText('Comida y bebida')).toHaveLength(2);

    // Nueva categoría with Todos on a one-expense name writes that one expense as custom text.
    const ipsum = () => within(dialog).getByRole('button', { name: /Cambiar categoría de Ipsum$/ });
    await user.click(ipsum());
    const second = screen.getByRole('dialog', { name: 'Categoría de «Ipsum»' });
    await user.click(within(second).getByRole('button', { name: 'Nueva categoría' }));
    await user.type(within(second).getByLabelText('Nombre de la categoría'), 'Mascotas');
    await user.click(within(second).getByRole('button', { name: 'Crear y asignar categoría' }));
    expect(stored().customCategories.map((c) => c.label)).toContain('Mascotas');
    await waitFor(() =>
      expect(api.puts.at(-1)).toEqual({
        entryId: 'x-3',
        category: 'OTHER',
        categoryCustom: 'Mascotas',
      }),
    );

    // Solo este still writes on the chip tap, and the month sheet stays open.
    const sit = () => within(dialog).getByRole('button', { name: /Cambiar categoría de Sit$/ });
    await user.click(sit());
    const third = screen.getByRole('dialog', { name: 'Categoría de «Sit»' });
    await user.click(within(third).getByRole('radio', { name: 'Solo este' }));
    await user.click(within(third).getByRole('button', { name: 'Ocio' }));
    await waitFor(() =>
      expect(api.puts.at(-1)).toEqual({
        entryId: 'x-5',
        category: 'ENTERTAINMENT',
        categoryCustom: '',
      }),
    );
    expect(stored().exceptions).toEqual({});
    expect(screen.getByRole('dialog', { name: 'diciembre 2026' })).toBeInTheDocument();
    const row = within(dialog)
      .getAllByRole('listitem')
      .find((li) => within(li).queryByText('Sit') !== null) as HTMLElement;
    expect(within(row).getByText('Ocio')).toBeInTheDocument();
    expect(
      within(row).getByRole('button', {
        name: /Ocio, confirmada\. Cambiar categoría de Sit/,
      }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText('desde Tricount')).toBeNull();
  });
});
