import {
  act,
  cleanup,
  fireEvent,
  type RenderResult,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { EMPTY_TAGS, type TagsData } from '../../domain/tags.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';
import { ExpenseList } from './ExpenseList.tsx';

const TOKEN = 'tSYNTH12345';

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// The list opens on Por mes; these tests read the full list, so they switch to Todos first.
function renderAll(ui: ReactElement): RenderResult {
  const result = render(ui);
  fireEvent.click(screen.getByRole('radio', { name: 'Todos' }));
  return result;
}

const snapshot = snapshotSchema.parse(syntheticSnapshot);
const ledger = normalize(snapshot);

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

function entry(id: string, description: string, date: string): Snapshot['entries'][number] {
  return {
    id,
    date,
    description,
    typeTransaction: 'NORMAL',
    status: 'ACTIVE',
    amount: { value: '-10.00', currency: 'EUR' },
    payerUuid: 'mem-a',
    category: 'UNCATEGORIZED',
    categoryCustom: '',
  };
}

// Writes eb:tags the way the persist middleware does and reads it back through the real store.
async function seedTags(tags: Partial<TagsData>): Promise<void> {
  localStorage.setItem(
    'eb:tags',
    JSON.stringify({
      state: {
        byToken: {
          [TOKEN]: { customCategories: [], nameRules: {}, exceptions: {}, excluded: [], ...tags },
        },
      },
      version: 1,
    }),
  );
  await useTagsStore.persist.rehydrate();
}

// Records the object useTags returns, to assert its identity.
const seen: { current: TagsData | null } = { current: null };
function Probe() {
  seen.current = useTags(TOKEN);
  return null;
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
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['diciembre 2026 · 535,50\u00a0€', 'noviembre 2026 · 395,00\u00a0€']);
  });

  it('switches to one flat list by amount with Importe and back with Fecha', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    // queryBy + not.toBeNull keeps the failure message on one line, which RED-evidence parsing needs.
    const group = screen.queryByRole('group', { name: 'Ordenar por' }) as HTMLElement;
    expect(group).not.toBeNull();
    const date = within(group).queryByRole('radio', { name: 'Fecha' }) as HTMLElement;
    expect(date).not.toBeNull();
    const amount = within(group).queryByRole('radio', { name: 'Importe' }) as HTMLElement;
    expect(amount).not.toBeNull();
    expect(date).toBeChecked();
    expect(amount).not.toBeChecked();

    await user.click(within(group).getByRole('radio', { name: 'Importe' }));
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    expect(amount).toBeChecked();
    expect(date).not.toBeChecked();
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(ledger.rows.length);
    expect(within(rows[0] as HTMLElement).getByText('Alquiler')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getAllByText('Supermercado')[0]).toBeInTheDocument();
    // The income row (a negative amount in the money-out convention) sorts last.
    expect(within(rows.at(-1) as HTMLElement).getByText('Nómina compartida')).toBeInTheDocument();

    await user.click(date);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    expect(date).toBeChecked();
  });

  it('shows the name in bold with the date and payer underneath', () => {
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const row = rowNamed('Alquiler');
    expect(within(row).getByText('Alquiler')).toHaveClass('font-semibold');
    expect(within(row).getByText('1 dic · pagó Persona B')).toBeInTheDocument();
    expect(within(row).getByText(/^507,00\s€$/)).toBeInTheDocument();
  });

  it('greys income, settle-up and not-counted rows and badges them', () => {
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);

    // The dimming sits on the name/badge span, the amount and the meta, never on the li.
    const dimmed = (row: HTMLElement, text: string | RegExp) =>
      expect(within(row).getByText(text).closest('.opacity-60')).not.toBeNull();

    const income = rowNamed('Nómina compartida');
    expect(income).not.toHaveClass('opacity-60');
    expect(within(income).getByText('Ingreso')).toBeInTheDocument();
    dimmed(income, 'Nómina compartida');
    dimmed(income, 'Ingreso');
    dimmed(income, /pagó/);

    const transfer = rowNamed('Liquidación');
    expect(within(transfer).getAllByText('Liquidación')).toHaveLength(2);
    dimmed(transfer, /pagó/);

    const settled = rowNamed('Gasto saldado');
    expect(within(settled).getByText('No cuenta')).toBeInTheDocument();
    dimmed(settled, 'Gasto saldado');
    dimmed(settled, 'No cuenta');
    dimmed(settled, /^30,00\s€$/);
    dimmed(settled, /pagó/);

    const foreign = rowNamed('Compra en dólares');
    expect(within(foreign).getByText('No cuenta')).toBeInTheDocument();

    const normal = rowNamed('Alquiler');
    expect(normal.querySelector('.opacity-60')).toBeNull();
    expect(within(normal).queryByText('No cuenta')).toBeNull();
  });

  it('renders a description that looks like markup as visible text', () => {
    const markup = '<img src=x onerror=alert(1)>';
    const { container } = renderAll(
      <ExpenseList
        ledger={inline([entry('x-1', markup, '2026-12-01 10:00:00.000000')])}
        token={TOKEN}
      />,
    );
    expect(screen.getByText(markup)).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });

  it('shows the empty state for a tricount without entries', () => {
    render(<ExpenseList ledger={inline([])} token={TOKEN} />);
    expect(screen.getByText('No hay movimientos en este tricount.')).toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
  });

  it('colors every row of a stored name rule, also after a rehydrate (CAT-02, STOR-01)', async () => {
    await seedTags({ nameRules: { lorem: 'std:restaurantes' } });
    renderAll(
      <ExpenseList
        ledger={inline([
          entry('x-1', 'Lorem', '2026-12-02 10:00:00.000000'),
          entry('x-2', 'lorém ', '2026-11-15 10:00:00.000000'),
          entry('x-3', 'Ipsum', '2026-12-01 10:00:00.000000'),
        ])}
        token={TOKEN}
      />,
    );
    for (const name of ['Lorem', 'lorém']) {
      const pill = within(rowNamed(name)).getByText('Restaurantes').parentElement as HTMLElement;
      expect(pill).toHaveClass('bg-(--cat)');
      expect(pill).toHaveAttribute('data-cat', 'orange');
    }
    expect(within(rowNamed('Ipsum')).getByText('Sin categoría')).toBeInTheDocument();
  });

  it('shows Sin categoría on every expense on a first visit and reads EMPTY_TAGS by identity', () => {
    expect(localStorage.getItem('eb:tags')).toBeNull();
    seen.current = null;
    renderAll(
      <>
        <Probe />
        <ExpenseList
          ledger={inline([
            entry('x-1', 'Lorem', '2026-12-02 10:00:00.000000'),
            entry('x-2', 'Ipsum', '2026-12-01 10:00:00.000000'),
          ])}
          token={TOKEN}
        />
      </>,
    );
    expect(screen.getAllByText('Sin categoría')).toHaveLength(2);
    expect(seen.current).toBe(EMPTY_TAGS);
    // Rendering never writes tags.
    expect(localStorage.getItem('eb:tags')).toBeNull();
  });

  describe('pill states (D-03, D-11, D-13, D-16, D-17)', () => {
    it('marks an exception with a white dot and leaves the rule pill without one', async () => {
      await seedTags({
        nameRules: { lorem: 'std:restaurantes' },
        exceptions: { 'x-2': 'std:ocio' },
      });
      renderAll(
        <ExpenseList
          ledger={inline([
            entry('x-1', 'Lorem', '2026-12-02 10:00:00.000000'),
            entry('x-2', 'lorem', '2026-12-01 10:00:00.000000'),
          ])}
          token={TOKEN}
        />,
      );
      const pinned = within(rowNamed('lorem')).getByText('Ocio').parentElement as HTMLElement;
      expect(pinned).toHaveAttribute('data-cat', 'purple');
      expect(pinned.querySelector('[aria-hidden="true"]')).toHaveClass('size-2', 'bg-white');
      const ruled = within(rowNamed('Lorem')).getByText('Restaurantes')
        .parentElement as HTMLElement;
      expect(ruled.querySelector('[aria-hidden="true"]')).toBeNull();
    });

    it('shows the neutral Sin categoría pill for an explicit none rule', async () => {
      await seedTags({ nameRules: { ipsum: 'none' } });
      renderAll(
        <ExpenseList
          ledger={inline([entry('x-1', 'Ipsum', '2026-12-01 10:00:00.000000')])}
          token={TOKEN}
        />,
      );
      const pill = within(rowNamed('Ipsum')).getByText('Sin categoría')
        .parentElement as HTMLElement;
      expect(pill).toHaveClass('bg-gray-100');
      expect(pill).not.toHaveAttribute('data-cat');
    });

    it('locks a Tricount-categorized row and says where the category comes from', () => {
      renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
      const row = rowNamed('Supermercado');
      const pill = row.querySelector('[data-cat]') as HTMLElement;
      expect(pill).toHaveAttribute('data-cat', 'green');
      expect(pill).toHaveClass('bg-(--cat)');
      expect(pill.textContent).toBe('Supermercado, desde Tricount, no se puede cambiar aquí');
      expect(within(row).getByText('desde Tricount')).toBeInTheDocument();
      // D-03: a lock icon and no button; the tagging control (02-04) never wraps a locked pill.
      expect(pill.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      expect(within(row).queryByRole('button')).toBeNull();
      // Rows without a Tricount category show no such line.
      expect(within(rowNamed('Alquiler')).queryByText('desde Tricount')).toBeNull();
    });

    it('gives income and settle-up rows no pill and a SETTLED expense a pill that is not dimmed', () => {
      renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
      for (const name of ['Nómina compartida', 'Liquidación']) {
        const row = rowNamed(name);
        expect(row.querySelector('[data-cat]')).toBeNull();
        expect(within(row).queryByText('Sin categoría')).toBeNull();
      }
      const settled = rowNamed('Gasto saldado');
      expect(within(settled).getByText('No cuenta')).toBeInTheDocument();
      const pill = within(settled).getByText('Sin categoría').parentElement as HTMLElement;
      expect(pill.closest('.opacity-60')).toBeNull();
    });

    it('shows no pill for a ledger without entries', () => {
      render(<ExpenseList ledger={inline([])} token={TOKEN} />);
      expect(screen.getByText('No hay movimientos en este tricount.')).toBeInTheDocument();
      expect(screen.queryByText('Sin categoría')).toBeNull();
    });
  });
});

describe('keyword suggestion pill (CAT-05, D-13)', () => {
  it('shows an untagged keyword name as a dashed pill and turns it solid when a category is picked', async () => {
    const user = userEvent.setup();
    const entries = [entry('x-1', 'Mercadona', '2026-12-01 10:00:00.000000')];
    const seed: Snapshot = {
      ...snapshot,
      entries,
      diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
    };
    const api = installTricountApi({ snapshot: seed });
    renderApp(seed);
    await user.click(await screen.findByRole('radio', { name: 'Todos' }));
    const row = rowNamed('Mercadona');
    const button = within(row).getByRole('button', { name: /sugerida sin confirmar/ });
    const pill = within(button).getByText('Supermercado').parentElement as HTMLElement;
    expect(pill).toHaveClass('border-dashed');
    expect(pill).toHaveAttribute('data-cat', 'green');
    expect(pill).not.toHaveClass('bg-(--cat)');
    expect(within(pill).getByText('?')).toBeInTheDocument();

    await user.click(button);
    const dialog = screen.getByRole('dialog');
    const chips = within(dialog)
      .getAllByRole('button')
      .filter((chip) => chip.hasAttribute('aria-pressed'));
    expect(chips.length).toBeGreaterThan(0);
    expect(chips.filter((chip) => chip.getAttribute('aria-pressed') === 'true')).toHaveLength(0);

    // 'Todos' on a name with one expense is one write, sent after 'Guardar' (D-02).
    await user.click(within(dialog).getByRole('button', { name: 'Supermercado' }));
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'x-1', category: 'GROCERIES', categoryCustom: '' }]),
    );
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules ?? {}).toEqual({});
    const after = within(rowNamed('Mercadona')).getByText('Supermercado')
      .parentElement as HTMLElement;
    expect(after).not.toHaveClass('border-dashed');
    expect(after).toHaveClass('bg-(--cat)');
    expect(within(after).queryByText('?')).toBeNull();
  });
});

describe('a category filter whose category was deleted (WR-02)', () => {
  const CUSTOM_ID = 'cus:00000000-0000-4000-8000-000000000001';

  it('falls back to all categories, in the select, the count and the list', async () => {
    const user = userEvent.setup();
    await seedTags({
      customCategories: [{ id: CUSTOM_ID, label: 'Mascotas', color: 'blue' }],
      nameRules: { lorem: CUSTOM_ID },
    });
    renderAll(
      <ExpenseList
        ledger={inline([
          entry('x-1', 'Lorem', '2026-12-02 10:00:00.000000'),
          entry('x-2', 'Ipsum', '2026-12-01 10:00:00.000000'),
        ])}
        token={TOKEN}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Filtros' }));
    await user.selectOptions(screen.getByLabelText('Categoría'), 'Mascotas');
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();
    expect(screen.queryAllByText('Ipsum')).toHaveLength(0);

    // The Categorías screen deletes the category while the filter is still set.
    act(() => useTagsStore.getState().deleteCategory(TOKEN, CUSTOM_ID, 'none'));

    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.getByLabelText('Categoría')).toHaveValue('');
    expect(screen.queryByText('Nada coincide con tu búsqueda')).toBeNull();
    expect(screen.getAllByText('Ipsum').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Lorem').length).toBeGreaterThan(0);
  });
});
