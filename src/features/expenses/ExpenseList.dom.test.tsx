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
import { bulkTiming } from '../../data/bulkWrite.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { EMPTY_TAGS, type TagsData } from '../../domain/tags.ts';
import { es } from '../../i18n/es.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';
import { CategoryPill } from './CategoryPill.tsx';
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

// An entry whose category is already stored in Tricount (what the app reads back, D-01).
function stored(
  id: string,
  description: string,
  date: string,
  category: string,
  categoryCustom = '',
): Snapshot['entries'][number] {
  return { ...entry(id, description, date), category, categoryCustom };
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

  it('always lists by date with no sort control', () => {
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    expect(screen.queryByRole('group', { name: 'Ordenar por' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Importe' })).toBeNull();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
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

  it('colors every row of a Tricount-stored category, whatever the name rules say (CAT-02, CAT-04)', () => {
    renderAll(
      <ExpenseList
        ledger={inline([
          stored('x-1', 'Lorem', '2026-12-02 10:00:00.000000', 'FOOD_AND_DRINK'),
          stored('x-2', 'lorém ', '2026-11-15 10:00:00.000000', 'FOOD_AND_DRINK'),
          entry('x-3', 'Ipsum', '2026-12-01 10:00:00.000000'),
        ])}
        token={TOKEN}
      />,
    );
    for (const name of ['Lorem', 'lorém']) {
      const pill = within(rowNamed(name)).getByText('Comida y bebida').parentElement as HTMLElement;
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
    it('shows each expense its own stored category: no name rule or exception marker decides (D-01, D-07)', () => {
      renderAll(
        <ExpenseList
          ledger={inline([
            stored('x-1', 'Lorem', '2026-12-02 10:00:00.000000', 'FOOD_AND_DRINK'),
            stored('x-2', 'lorem', '2026-12-01 10:00:00.000000', 'ENTERTAINMENT'),
          ])}
          token={TOKEN}
        />,
      );
      const first = within(rowNamed('Lorem')).getByText('Comida y bebida')
        .parentElement as HTMLElement;
      const second = within(rowNamed('lorem')).getByText('Ocio').parentElement as HTMLElement;
      expect(first).toHaveAttribute('data-cat', 'orange');
      expect(second).toHaveAttribute('data-cat', 'purple');
      expect(second.querySelector('.bg-surface')).toBeNull();
    });

    it('shows the neutral Sin categoría pill for an expense Tricount has no category for', () => {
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

    it('lets a Tricount-categorized row be edited: a button that reads confirmada, with no lock or marker (D-07)', () => {
      renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
      const row = rowNamed('Supermercado');
      const pill = row.querySelector('[data-cat]') as HTMLElement;
      expect(pill).toHaveAttribute('data-cat', 'green');
      expect(pill).toHaveClass('bg-(--cat)');
      expect(pill.textContent).toBe('Compras');
      expect(pill.querySelector('svg')).toBeNull();
      expect(
        within(row).getByRole('button', {
          name: 'Compras, confirmada. Cambiar categoría de Supermercado',
        }),
      ).toBeInTheDocument();
      // Nothing on screen says a category is locked or where it came from.
      expect(screen.queryByText('desde Tricount')).toBeNull();
      expect(screen.queryByText(/no se puede cambiar/)).toBeNull();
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

describe('the clickable category pill (quick 261231-qjx)', () => {
  it('reads as clickable: pointer, hover and pressed looks on the chip', () => {
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const button = within(rowNamed('Supermercado')).getByRole('button', {
      name: /Cambiar categoría de/,
    });
    expect(button).toHaveClass('cursor-pointer');
    expect(button.firstElementChild).toHaveClass(
      'group-hover:brightness-90',
      'group-active:brightness-75',
    );
    expect(button.firstElementChild?.className).not.toContain('scale');
  });

  it('leaves a pill without onPress as a plain chip', () => {
    const { container } = render(
      <CategoryPill resolved={{ categoryId: 'none', source: 'none' }} category={null} name="x" />,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.firstElementChild?.className).not.toContain('group-hover');
    expect(container.firstElementChild?.className).not.toContain('group-active');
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
    const pill = within(button).getByText('Compras').parentElement as HTMLElement;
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
    await user.click(within(dialog).getByRole('button', { name: 'Compras' }));
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'x-1', category: 'GROCERIES', categoryCustom: '' }]),
    );
    expect(useTagsStore.getState().byToken[TOKEN]?.nameRules ?? {}).toEqual({});
    const after = within(rowNamed('Mercadona')).getByText('Compras').parentElement as HTMLElement;
    expect(after).not.toHaveClass('border-dashed');
    expect(after).toHaveClass('bg-(--cat)');
    expect(within(after).queryByText('?')).toBeNull();
  });
});

describe('Tricount-history suggestion (D-03, D-04, D-05, SYNC-03)', () => {
  function seedOf(entries: Snapshot['entries']): Snapshot {
    return {
      ...snapshot,
      entries,
      diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
    };
  }

  // Tracer: a new expense shows its name's most used Tricount category as a dashed suggestion, the
  // strip counts it, and nothing is written without a confirmation. 'Lorem' has no keyword, so only
  // the history can produce the pill.
  it('suggests the most used Tricount category of the name on an untagged expense and writes nothing', async () => {
    const user = userEvent.setup();
    const seed = seedOf([
      stored('x-1', 'Lorem', '2026-12-01 10:00:00.000000', 'FOOD_AND_DRINK'),
      stored('x-2', 'Lorem', '2026-12-02 10:00:00.000000', 'FOOD_AND_DRINK'),
      entry('x-3', 'Lorem', '2026-12-03 10:00:00.000000'),
    ]);
    const api = installTricountApi({ snapshot: seed });
    renderApp(seed);
    await user.click(await screen.findByRole('radio', { name: 'Todos' }));

    const button = await screen.findByRole('button', { name: /sugerida sin confirmar/ });
    const pill = within(button).getByText('Comida y bebida').parentElement as HTMLElement;
    expect(pill).toHaveClass('border-dashed');
    expect(pill).toHaveAttribute('data-cat', 'orange');
    expect(
      screen.getByRole('button', { name: 'Revisar sugerencias pendientes' }),
    ).toHaveTextContent('1 sugerencia pendiente · Revisar');
    expect(api.puts).toEqual([]);
  });

  it('puts the history above the keyword table (D-04)', async () => {
    const user = userEvent.setup();
    // 'Mercadona' alone would suggest GROCERIES; the tricount already filed it under TRANSPORT.
    const seed = seedOf([
      stored('x-1', 'Mercadona', '2026-12-01 10:00:00.000000', 'TRANSPORT'),
      entry('x-2', 'Mercadona', '2026-12-02 10:00:00.000000'),
    ]);
    installTricountApi({ snapshot: seed });
    renderApp(seed);
    await user.click(await screen.findByRole('radio', { name: 'Todos' }));
    const button = await screen.findByRole('button', { name: /sugerida sin confirmar/ });
    expect(within(button).getByText('Transporte')).toBeInTheDocument();
  });
});

describe('a category filter whose category was deleted (WR-02)', () => {
  const CUSTOM_ID = 'cus:00000000-0000-4000-8000-000000000001';

  it('falls back to all categories, in the select, the count and the list', async () => {
    const user = userEvent.setup();
    // The custom category exists on this device only: no expense carries its label as Tricount custom
    // text (one that did would make it a category Tricount holds, which a local delete cannot remove).
    await seedTags({ customCategories: [{ id: CUSTOM_ID, label: 'Plantas', color: 'blue' }] });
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
    await user.selectOptions(screen.getByLabelText('Categoría'), 'Plantas');
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();
    expect(screen.queryAllByText('Ipsum')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Filtros (1)' }));
    expect(screen.getByLabelText('Categoría')).toHaveValue(CUSTOM_ID);

    // The Categorías screen deletes the category while the filter is still set.
    act(() => useTagsStore.getState().deleteCategory(TOKEN, CUSTOM_ID, 'none'));

    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.getByLabelText('Categoría')).toHaveValue('');
    expect(screen.queryByText('Nada coincide con tu búsqueda')).toBeNull();
    expect(screen.getAllByText('Ipsum').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Lorem').length).toBeGreaterThan(0);
  });
});

// D-22 answer 1: OTHER with empty text is never written over an expense whose Tricount entry keeps
// custom text, because the API cannot clear that text and Tricount would keep showing it.
describe('the tag announcement (IN-08)', () => {
  it('changes the live region text when the same category is picked twice, so it is announced again', async () => {
    const user = userEvent.setup();
    const entries = [entry('x-1', 'Mercadona', '2026-12-01 10:00:00.000000')];
    const seed: Snapshot = {
      ...snapshot,
      entries,
      diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
    };
    installTricountApi({ snapshot: seed });
    renderApp(seed);
    await user.click(await screen.findByRole('radio', { name: 'Todos' }));

    async function tagCompras(): Promise<string> {
      await user.click(
        within(rowNamed('Mercadona')).getByRole('button', { name: /Cambiar categoría/ }),
      );
      const dialog = screen.getByRole('dialog');
      await user.click(within(dialog).getByRole('radio', { name: 'Solo este' }));
      await user.click(within(dialog).getByRole('button', { name: 'Compras' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      return (screen.getAllByRole('status').find((el) => el.textContent?.includes('Compras'))
        ?.textContent ?? '') as string;
    }

    const first = await tagCompras();
    const second = await tagCompras();
    expect(first).toContain(es.tagAnnouncement('Mercadona', 'Compras'));
    expect(second).toContain(es.tagAnnouncement('Mercadona', 'Compras'));
    expect(second).not.toBe(first);
  });
});

describe('OTHER over custom text (D-22 answer 1)', () => {
  beforeEach(() => {
    vi.spyOn(bulkTiming, 'sleep').mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // 'Regalo cumple' has no keyword (D-22): k-1 keeps text, k-2 is stored OTHER, k-3 is untagged and
  // suggested OTHER by the history of k-2.
  const seed = (): Snapshot => {
    const entries = [
      stored('k-1', 'Regalo cumple', '2026-12-01 10:00:00.000000', 'UNCATEGORIZED', 'Regalos'),
      stored('k-2', 'Regalo cumple', '2026-12-02 10:00:00.000000', 'OTHER'),
      entry('k-3', 'Regalo cumple', '2026-12-03 10:00:00.000000'),
    ];
    return { ...snapshot, entries, diagnostics: { dropped: 0, totalUpstreamEntries: 3 } };
  };

  async function openPill(user: ReturnType<typeof userEvent.setup>, pill: RegExp) {
    await user.click(await screen.findByRole('radio', { name: 'Todos' }));
    await user.click(await screen.findByRole('button', { name: pill }));
    return screen.getByRole('dialog', { name: 'Categoría de «Regalo cumple»' });
  }

  it("blocks OTHER under 'Solo este' for an expense that keeps text, and still writes another code", async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot: seed() });
    renderApp(seed());
    const dialog = await openPill(
      user,
      /^Sin categoría, sin categoría\. Cambiar categoría de Regalo cumple$/,
    );
    await user.click(within(dialog).getByRole('radio', { name: 'Solo este' }));

    const other = within(dialog).getByRole('button', { name: 'Otros' });
    expect(other).toBeDisabled();
    expect(other).toHaveAccessibleDescription(es.otherBlockedHint);
    await user.click(within(dialog).getByRole('button', { name: 'Shopping' }));
    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'k-1', category: 'SHOPPING', categoryCustom: '' }]),
    );
  });

  it("offers OTHER under 'Solo este' for an expense with no text", async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot: seed() });
    renderApp(seed());
    const dialog = await openPill(
      user,
      /^Otros, sugerida sin confirmar\. Cambiar categoría de Regalo cumple$/,
    );
    await user.click(within(dialog).getByRole('radio', { name: 'Solo este' }));

    expect(within(dialog).getByRole('button', { name: 'Otros' })).toBeEnabled();
    await user.click(within(dialog).getByRole('button', { name: 'Otros' }));
    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'k-3', category: 'OTHER', categoryCustom: '' }]),
    );
  });

  it("blocks OTHER under 'Todos' when any expense of the name keeps text, and writes nothing", async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot: seed() });
    renderApp(seed());
    const dialog = await openPill(user, /^Otros, confirmada\. Cambiar categoría de Regalo cumple$/);

    expect(within(dialog).getByRole('button', { name: 'Otros' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(api.puts).toEqual([]);
  });

  it('skips a row that keeps text when the review confirms OTHER for its name', async () => {
    const user = userEvent.setup();
    const entries = [
      stored('c-1', 'Café', '2026-12-01 10:00:00.000000', 'UNCATEGORIZED', 'Viejo'),
      entry('c-2', 'Café', '2026-12-02 10:00:00.000000'),
    ];
    const cafe: Snapshot = {
      ...snapshot,
      entries,
      diagnostics: { dropped: 0, totalUpstreamEntries: 2 },
    };
    const api = installTricountApi({ snapshot: cafe });
    renderApp(cafe);
    await user.click(await screen.findByRole('radio', { name: 'Todos' }));

    await user.click(await screen.findByRole('button', { name: 'Revisar sugerencias pendientes' }));
    const review = screen.getByRole('dialog', { name: 'Revisar sugerencias' });
    await user.click(within(review).getByRole('button', { name: /Cambiar categoría de Café/ }));
    const draft = screen.getByRole('dialog', { name: 'Categoría de «Café»' });
    await user.click(within(draft).getByRole('button', { name: 'Otros' }));
    await user.click(within(review).getByRole('button', { name: 'Confirmar seleccionadas' }));

    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'c-2', category: 'OTHER', categoryCustom: '' }]),
    );
  });
});
