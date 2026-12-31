import {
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
import { WRITE_GAP_MS } from '../../../shared/categoryWrite.ts';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { bulkTiming } from '../../data/bulkWrite.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';
import { CategorySheet } from './CategorySheet.tsx';
import { ExpenseList } from './ExpenseList.tsx';

const TOKEN = 'tSYNTH12345';

beforeEach(() => {
  // The real wait between bulk writes is 1.5 s; tests that need to see it replace this stub.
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

// The list opens on Por mes; these tests read the full list, so they switch to Todos first.
function renderAll(ui: ReactElement): RenderResult {
  const result = render(ui);
  fireEvent.click(screen.getByRole('radio', { name: 'Todos' }));
  return result;
}

const snapshot = snapshotSchema.parse(syntheticSnapshot);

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

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

// Invented names that must never match a keyword suggestion (02-07).
const loremLedger = inline([
  entry('e1', 'Lorem', '2026-12-02'),
  entry('e2', 'lorém ', '2026-11-15'),
  entry('e3', 'Ipsum', '2026-12-01'),
]);

function rowNamed(name: string): HTMLElement {
  const item = screen
    .getAllByRole('listitem')
    .find((li) => within(li).queryAllByText(name).length > 0);
  if (!item) throw new Error(`no row named ${name}`);
  return item;
}

function rowNames(): (string | null | undefined)[] {
  return screen.getAllByRole('listitem').map((li) => li.querySelector('.truncate')?.textContent);
}

function chips(dialog: HTMLElement): HTMLElement[] {
  return within(dialog)
    .getAllByRole('button')
    .filter((button) => button.hasAttribute('aria-pressed'));
}

function pillOf(row: HTMLElement, label: string): HTMLElement {
  const text = within(row).getAllByText(label)[0] as HTMLElement;
  return text.parentElement as HTMLElement;
}

function snapshotOf(entries: Snapshot['entries']): Snapshot {
  return {
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  };
}

// Renders the real App over the in-memory Tricount and opens the Todos list.
async function renderWithTricount(
  user: ReturnType<typeof userEvent.setup>,
  seed: Snapshot,
): Promise<ReturnType<typeof installTricountApi>> {
  const api = installTricountApi({ snapshot: seed });
  renderApp(seed);
  await user.click(await screen.findByRole('radio', { name: 'Todos' }));
  return api;
}

// Todos (D-02): a chip only selects; 'Guardar' writes. Waits for the result and closes the progress
// sheet, which leaves the list showing what Tricount now holds.
async function saveAll(user: ReturnType<typeof userEvent.setup>, label: string, saved: string) {
  const dialog = screen.getByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: label }));
  await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
  expect(await screen.findByText(saved)).toBeInTheDocument();
  const buttons = within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Cerrar' });
  await user.click(buttons[buttons.length - 1] as HTMLElement);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

// Holds every write POST until `release` is called, so a test can look at the screen mid-request.
function holdWrites(): () => void {
  const real = globalThis.fetch;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    init?.method === 'POST' ? gate.then(() => real(input, init)) : real(input, init),
  );
  return release;
}

describe('CategorySheet', () => {
  it('tags a name from a row with Todos, writes it to Tricount and keeps it after the refresh', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(
      user,
      snapshotOf([
        entry('e1', 'Lorem', '2026-12-02'),
        entry('e2', 'lorém ', '2026-11-15'),
        entry('e3', 'Ipsum', '2026-12-01'),
      ]),
    );
    const order = rowNames();

    await user.click(
      screen.getByRole('button', {
        name: 'Sin categoría, sin categoría. Cambiar categoría de Lorem',
      }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Categoría de «Lorem»' });
    expect(chips(dialog).map((chip) => chip.textContent)).toEqual([
      'Sin categoría',
      'Compras',
      'Comida y bebida',
      'Transporte',
      'Viajes',
      'Ocio',
      'Salud',
      'Alquiler y cargos',
      'Shopping',
      'Seguros',
      'Otros',
    ]);

    await saveAll(user, 'Comida y bebida', '2 guardados');

    for (const name of ['Lorem', 'lorém']) {
      const pill = pillOf(rowNamed(name), 'Comida y bebida');
      expect(pill).toHaveClass('bg-(--cat)');
      expect(pill).toHaveAttribute('data-cat', 'orange');
    }
    expect(within(rowNamed('Ipsum')).getByText('Sin categoría')).toBeInTheDocument();
    expect(rowNames()).toEqual(order);
    expect(api.puts.map((put) => put.entryId).sort()).toEqual(['e1', 'e2']);
    for (const put of api.puts) expect(put.category).toBe('FOOD_AND_DRINK');

    // The refetch after the run reads Tricount's state back and saves it in the snapshot cache.
    await waitFor(() => {
      const cached = JSON.parse(localStorage.getItem(`eb:snap:${TOKEN}`) as string);
      const categories = cached.data.snapshot.entries.map((e: { id: string; category: string }) => [
        e.id,
        e.category,
      ]);
      expect(categories).toEqual([
        ['e1', 'FOOD_AND_DRINK'],
        ['e2', 'FOOD_AND_DRINK'],
        ['e3', 'UNCATEGORIZED'],
      ]);
    });
    // No name rule is stored (D-01).
    const blob = localStorage.getItem('eb:tags');
    expect(
      blob === null || !('lorem' in (JSON.parse(blob).state.byToken[TOKEN]?.nameRules ?? {})),
    ).toBe(true);
  });

  it('marks the selected category in the sheet with aria-pressed, a ring and a check', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={loremLedger} token={TOKEN} />);
    await user.click(
      screen.getAllByRole('button', { name: /Cambiar categoría de Lorem/ })[0] as HTMLElement,
    );
    const dialog = screen.getByRole('dialog', { name: 'Categoría de «Lorem»' });
    await user.click(within(dialog).getByRole('button', { name: 'Comida y bebida' }));

    for (const chip of chips(dialog)) {
      const current = chip.textContent === 'Comida y bebida';
      expect(chip).toHaveAttribute('aria-pressed', String(current));
      expect(chip.classList.contains('ring-accent')).toBe(current);
      expect(chip.querySelector('svg') !== null).toBe(current);
    }
  });

  it('selects Sin categoría like any chip, with nothing to write when no expense has a category', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={loremLedger} token={TOKEN} />);
    const order = rowNames();
    await user.click(
      screen.getAllByRole('button', { name: /Cambiar categoría de Lorem/ })[0] as HTMLElement,
    );
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Sin categoría' }));

    expect(
      within(dialog).getByRole('button', { name: 'Sin categoría', pressed: true }),
    ).toHaveClass('ring-2', 'ring-accent');
    expect(
      chips(dialog).filter((chip) => chip.getAttribute('aria-pressed') === 'true'),
    ).toHaveLength(1);
    // No Lorem expense holds a Tricount category, so writing 'Sin categoría' would change nothing.
    expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (0)' })).toBeChecked();
    expect(within(dialog).getByRole('button', { name: 'Guardar' })).toBeDisabled();
    expect(rowNames()).toEqual(order);
  });

  it('offers a tagging control on every expense row, Tricount-categorized and SETTLED included, and none on income and settle-up rows (D-07)', () => {
    renderAll(<ExpenseList ledger={normalize(snapshot)} token={TOKEN} />);
    const stored = rowNamed('Supermercado');
    expect(
      within(stored).getByRole('button', { name: /Cambiar categoría de Supermercado/ }),
    ).toBeInTheDocument();
    expect(stored.querySelector('[data-cat] svg')).toBeNull();
    for (const name of ['Nómina compartida', 'Liquidación']) {
      expect(
        within(rowNamed(name)).queryByRole('button', { name: /Cambiar categoría/ }),
      ).toBeNull();
    }
    expect(
      within(rowNamed('Gasto saldado')).getByRole('button', {
        name: /Cambiar categoría de Gasto saldado/,
      }),
    ).toBeInTheDocument();
  });

  it('renders a name that looks like markup as text and adds no img', async () => {
    const user = userEvent.setup();
    const markup = '<img src=x onerror=alert(1)>';
    const { container } = renderAll(
      <ExpenseList ledger={inline([entry('m1', markup, '2026-12-02')])} token={TOKEN} />,
    );
    expect(within(rowNamed(markup)).getByText(markup)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: `Sin categoría, sin categoría. Cambiar categoría de ${markup}`,
      }),
    );
    expect(screen.getByRole('dialog', { name: `Categoría de «${markup}»` })).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });

  it('scrolls inside the viewport and truncates tag labels to one line', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={loremLedger} token={TOKEN} />);
    await user.click(
      screen.getAllByRole('button', { name: /Cambiar categoría de Lorem/ })[0] as HTMLElement,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('max-h-[85dvh]', 'overflow-y-auto');
    for (const chip of chips(dialog)) {
      expect(chip.querySelector('span')).toHaveClass('truncate');
    }
  });

  it('lays the tags out in one wrapping group with Nueva categoría last', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={loremLedger} token={TOKEN} />);
    await user.click(
      screen.getAllByRole('button', { name: /Cambiar categoría de Lorem/ })[0] as HTMLElement,
    );
    const dialog = screen.getByRole('dialog');
    const group = chips(dialog)[0]?.parentElement as HTMLElement;
    expect(group).toHaveClass('flex', 'flex-wrap');
    for (const chip of chips(dialog)) expect(chip.parentElement).toBe(group);
    expect(within(dialog).getByRole('button', { name: 'Nueva categoría' })).toBe(
      group.lastElementChild,
    );
  });
  describe('scope toggle', () => {
    // x-1 is newer, so it is the first row and x-2 the second.
    const pairEntries = () => [
      entry('x-1', 'Lorem', '2026-12-02'),
      entry('x-2', 'Lorem', '2026-12-01'),
    ];
    const rowButton = (index: number) =>
      within(screen.getAllByRole('listitem')[index] as HTMLElement).getByRole('button');

    it('tags every row with Todos after Guardar and writes one row to Tricount with Solo este', async () => {
      const user = userEvent.setup();
      const api = await renderWithTricount(user, snapshotOf(pairEntries()));

      await user.click(rowButton(1));
      const group = screen.getByRole('group', { name: 'Aplicar a' });
      expect(within(group).getByRole('radio', { name: 'Solo este' })).not.toBeChecked();
      expect(within(group).getByRole('radio', { name: 'Todos "Lorem" (2)' })).toBeChecked();

      // A chip tap only selects: nothing is written and the sheet stays open until 'Guardar'.
      await user.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Comida y bebida' }),
      );
      expect(screen.getByRole('dialog', { name: 'Categoría de «Lorem»' })).toBeInTheDocument();
      expect(api.puts).toEqual([]);

      await user.click(screen.getByRole('button', { name: 'Guardar' }));
      expect(await screen.findByText('2 guardados')).toBeInTheDocument();
      expect(api.puts.map((put) => put.entryId).sort()).toEqual(['x-1', 'x-2']);
      expect(stored().nameRules).toEqual({});
    });

    it('Solo este writes one expense on the chip tap, with no Guardar step', async () => {
      const user = userEvent.setup();
      const api = await renderWithTricount(user, snapshotOf(pairEntries()));

      await user.click(rowButton(1));
      await user.click(screen.getByRole('radio', { name: 'Solo este' }));
      expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ocio' }));

      await waitFor(() =>
        expect(api.puts).toEqual([
          { entryId: 'x-2', category: 'ENTERTAINMENT', categoryCustom: '' },
        ]),
      );
      // Tricount's category now decides the row: it reads as confirmed and stays editable (D-07).
      const written = screen.getAllByRole('listitem')[1] as HTMLElement;
      expect(within(written).getByText('Ocio')).toBeInTheDocument();
      expect(
        within(written).getByRole('button', {
          name: 'Ocio, confirmada. Cambiar categoría de Lorem',
        }),
      ).toBeInTheDocument();
      expect(screen.queryByText('desde Tricount')).toBeNull();
      // The other expense of the name was not written; it only shows Ocio as an unconfirmed
      // suggestion from the name's Tricount history (D-03, D-05).
      const sibling = within(screen.getAllByRole('listitem')[0] as HTMLElement).getByText('Ocio')
        .parentElement as HTMLElement;
      expect(sibling).toHaveClass('border-dashed');
      expect(api.puts).toHaveLength(1);
      expect(stored().nameRules).toEqual({});
      expect(stored().exceptions).toEqual({});
    });

    const open = async (user: ReturnType<typeof userEvent.setup>, index: number) =>
      user.click(rowButton(index));
    const pick = async (user: ReturnType<typeof userEvent.setup>, label: string) =>
      user.click(within(screen.getByRole('dialog')).getByRole('button', { name: label }));
    const stored = () => {
      const blob = localStorage.getItem('eb:tags');
      return blob === null
        ? { nameRules: {}, exceptions: {}, customCategories: [] }
        : JSON.parse(blob).state.byToken[TOKEN];
    };

    it('Todos overwrites rows Solo este already wrote and counts only those that differ (D-02)', async () => {
      const user = userEvent.setup();
      const entries = [
        entry('x-1', 'Lorem', '2026-12-03'),
        entry('x-2', 'Lorem', '2026-12-02'),
        entry('x-3', 'Lorem', '2026-12-01'),
      ];
      const api = await renderWithTricount(user, snapshotOf(entries));
      await open(user, 1);
      await user.click(screen.getByRole('radio', { name: 'Solo este' }));
      await pick(user, 'Ocio');
      await waitFor(() => expect(api.puts).toHaveLength(1));
      await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3));
      // x-2 is now locked, so the next row down is the third listitem and still a button.
      await open(user, 2);
      await user.click(screen.getByRole('radio', { name: 'Solo este' }));
      await pick(user, 'Salud');
      await waitFor(() => expect(api.puts).toHaveLength(2));

      await open(user, 0);
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (3)' })).toBeChecked();
      // x-2 already holds ENTERTAINMENT, so choosing it leaves two expenses to write.
      await user.click(within(dialog).getByRole('button', { name: 'Ocio' }));
      expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (2)' })).toBeChecked();
      await saveAll(user, 'Ocio', '2 guardados');

      expect(
        api.puts
          .slice(2)
          .map((put) => [put.entryId, put.category])
          .sort(),
      ).toEqual([
        ['x-1', 'ENTERTAINMENT'],
        ['x-3', 'ENTERTAINMENT'],
      ]);
      for (const item of screen.getAllByRole('listitem')) {
        expect(within(item).getByText('Ocio')).toBeInTheDocument();
      }
      expect(stored().exceptions).toEqual({});
      expect(stored().nameRules).toEqual({});
    });

    it('Solo este with Sin categoría on a row Tricount holds no category for sends nothing', async () => {
      const user = userEvent.setup();
      const api = await renderWithTricount(user, snapshotOf(pairEntries()));
      const before = rowButton(0).getAttribute('aria-label');
      await open(user, 0);
      await user.click(screen.getByRole('radio', { name: 'Solo este' }));
      await pick(user, 'Sin categoría');
      // The sheet closed and nothing went upstream: Tricount already stores no category.
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(api.puts).toEqual([]);
      expect(api.upstreamCalls().some((call) => call.method === 'PUT')).toBe(false);
      expect(stored().exceptions).toEqual({});
      expect(rowButton(0).getAttribute('aria-label')).toBe(before);
    });

    it('Todos overwrites a row Tricount already categorized and counts it (D-02)', async () => {
      const user = userEvent.setup();
      const entries = [
        entry('x-1', 'Lorem', '2026-12-03'),
        entry('x-2', 'Lorem', '2026-12-02'),
        { ...entry('x-3', 'Lorem', '2026-12-01'), category: 'TRANSPORT' },
      ];
      const api = await renderWithTricount(user, snapshotOf(entries));
      await open(user, 0);
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (3)' })).toBeChecked();
      // The row already on TRANSPORT is not written when TRANSPORT is chosen.
      await user.click(within(dialog).getByRole('button', { name: 'Transporte' }));
      expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (2)' })).toBeChecked();
      await user.click(within(dialog).getByRole('button', { name: 'Ocio' }));
      expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (3)' })).toBeChecked();
      await saveAll(user, 'Ocio', '3 guardados');

      expect(api.puts.map((put) => put.entryId).sort()).toEqual(['x-1', 'x-2', 'x-3']);
      const overwritten = screen.getAllByRole('listitem')[2] as HTMLElement;
      expect(within(overwritten).getByText('Ocio')).toBeInTheDocument();
      expect(within(overwritten).queryByText('Transporte')).toBeNull();
    });

    it('shows a markup-like name as text in the Todos segment', async () => {
      const user = userEvent.setup();
      const markup = '<img src=x onerror=alert(1)>';
      const { container } = renderAll(
        <ExpenseList ledger={inline([entry('m1', markup, '2026-12-02')])} token={TOKEN} />,
      );
      await open(user, 0);
      const radio = screen.getByRole('radio', { name: `Todos "${markup}" (1)` });
      expect(radio.parentElement).toHaveTextContent(`Todos "${markup}" (1)`);
      expect(container.querySelector('img')).toBeNull();
      expect(document.querySelector('img')).toBeNull();
    });

    it('clamps a 60-character name in the title and truncates the Todos segment', async () => {
      const user = userEvent.setup();
      const long = 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do'.slice(0, 60);
      renderAll(<ExpenseList ledger={inline([entry('l1', long, '2026-12-02')])} token={TOKEN} />);
      await open(user, 0);
      expect(screen.getByRole('heading', { name: `Categoría de «${long}»` })).toHaveClass(
        'line-clamp-2',
      );
      const radio = screen.getByRole('radio', { name: `Todos "${long}" (1)` });
      expect(radio.parentElement?.querySelector('span')).toHaveClass('truncate');
    });

    it('offers no scope toggle in a sheet opened without countFor', () => {
      render(
        <CategorySheet
          name="Lorem"
          currentId={null}
          custom={[]}
          onPick={() => {}}
          onClose={() => {}}
        />,
      );
      expect(screen.queryByRole('radio')).toBeNull();
    });
  });
});

describe('Solo este writes one expense to Tricount (tracer)', () => {
  it('changes the pill at once, sends one PUT and still shows the category after the refresh', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshot);
    const release = holdWrites();

    await user.click(within(rowNamed('Café')).getByRole('button'));
    await user.click(screen.getByRole('radio', { name: 'Solo este' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Alquiler y cargos' }),
    );

    // The request is still held: the pill already reads RENT_AND_UTILITIES and Tricount has received nothing.
    expect(await within(rowNamed('Café')).findByText('Alquiler y cargos')).toBeInTheDocument();
    expect(api.puts).toEqual([]);

    release();
    await waitFor(() =>
      expect(api.puts).toEqual([
        { entryId: 'e-12', category: 'RENT_AND_UTILITIES', categoryCustom: '' },
      ]),
    );
    // The refresh after the write reads the category back (the proxy answers it from its write-through
    // cache, so no second registry read) and saves it in the snapshot cache.
    await waitFor(() => {
      const cached = JSON.parse(localStorage.getItem(`eb:snap:${TOKEN}`) as string);
      const cafe = cached.data.snapshot.entries.find((e: { id: string }) => e.id === 'e-12');
      expect(cafe.category).toBe('RENT_AND_UTILITIES');
    });
    expect(within(rowNamed('Café')).getByText('Alquiler y cargos')).toBeInTheDocument();

    const blob = localStorage.getItem('eb:tags');
    expect(blob === null || !blob.includes('e-12')).toBe(true);
  });
});

describe('Solo este failures and create-and-write (D-16, D-18)', () => {
  const REASON_503 = 'Tricount no responde ahora mismo. Inténtalo de nuevo en un rato.';

  // The pill's accessible name states its category and state, so an unchanged name means a full
  // rollback (Café carries a keyword suggestion, so its rolled-back pill is not 'Sin categoría').
  const pillName = (name: string) =>
    within(rowNamed(name)).getByRole('button').getAttribute('aria-label');

  // Taps a row's pill, picks Solo este and one category chip.
  async function tagOne(user: ReturnType<typeof userEvent.setup>, name: string, label: string) {
    await user.click(within(rowNamed(name)).getByRole('button'));
    await user.click(screen.getByRole('radio', { name: 'Solo este' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: label }));
  }

  it('rolls the pill back and shows the reason when Tricount answers 503, storing nothing', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshot);
    api.failPuts(503);
    const keysBefore = Object.keys(localStorage).sort();
    const nameBefore = pillName('Café');

    await tagOne(user, 'Café', 'Alquiler y cargos');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `No se pudo guardar en Tricount. ${REASON_503}`,
    );
    expect(pillName('Café')).toBe(nameBefore);
    expect(within(rowNamed('Café')).queryByText('Alquiler y cargos')).toBeNull();
    expect(api.puts).toEqual([]);
    // Nothing is queued: no new storage key and no pending write in the tags store.
    expect(Object.keys(localStorage).sort()).toEqual(keysBefore);
    const blob = localStorage.getItem('eb:tags');
    expect(blob === null || !blob.includes('e-12')).toBe(true);
  });

  it('fails at once when the browser is offline and rolls the pill back', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshot);
    api.failPuts('network');
    const nameBefore = pillName('Café');

    await tagOne(user, 'Café', 'Alquiler y cargos');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo guardar en Tricount. Sin conexión con el servidor.',
    );
    expect(pillName('Café')).toBe(nameBefore);
    expect(api.upstreamCalls().some((call) => call.method === 'PUT')).toBe(false);
  });

  it('rolls back only the failed expense and keeps an earlier successful write', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshot);

    await tagOne(user, 'Café', 'Alquiler y cargos');
    await waitFor(() => expect(api.puts).toHaveLength(1));
    api.failPuts(503);
    await tagOne(user, 'Té', 'Ocio');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(within(rowNamed('Té')).getByText('Sin categoría')).toBeInTheDocument();
    expect(within(rowNamed('Café')).getByText('Alquiler y cargos')).toBeInTheDocument();
    expect(api.puts.map((put) => put.entryId)).toEqual(['e-12']);
  });

  it('carries the rate-limit reason on a 429', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshot);
    api.failPuts(429);
    const nameBefore = pillName('Café');

    await tagOne(user, 'Café', 'Alquiler y cargos');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tricount está limitando las peticiones.',
    );
    expect(pillName('Café')).toBe(nameBefore);
  });

  it('clears the alert on a later successful write and with Cerrar', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshot);
    api.failPuts(503);
    await tagOne(user, 'Café', 'Alquiler y cargos');
    const alert = await screen.findByRole('alert');

    await user.click(within(alert).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('alert')).toBeNull();

    await tagOne(user, 'Café', 'Alquiler y cargos');
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    api.succeedPuts();
    await tagOne(user, 'Café', 'Alquiler y cargos');
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(api.puts).toEqual([
      { entryId: 'e-12', category: 'RENT_AND_UTILITIES', categoryCustom: '' },
    ]);
  });

  it('Nueva categoría with Solo este keeps it on this device and writes it as custom text', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshot);

    await user.click(within(rowNamed('Café')).getByRole('button'));
    await user.click(screen.getByRole('radio', { name: 'Solo este' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Nueva categoría' }));
    await user.type(within(dialog).getByLabelText('Nombre de la categoría'), 'Plantas');
    await user.click(within(dialog).getByRole('button', { name: 'Crear y asignar categoría' }));

    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'e-12', category: 'OTHER', categoryCustom: 'Plantas' }]),
    );
    const tags = JSON.parse(localStorage.getItem('eb:tags') as string).state.byToken[TOKEN];
    expect(tags.customCategories.map((c: { label: string }) => c.label)).toEqual(['Plantas']);
    expect(tags.exceptions).toEqual({});
    expect(await within(rowNamed('Café')).findByText('Plantas')).toBeInTheDocument();
  });
});

describe('Todos writes every expense of a name to Tricount (tracer)', () => {
  // Three 'Café' expenses, newest first; the oldest is already GROCERIES in Tricount.
  const cafes = () => [
    entry('c-1', 'Café', '2026-12-03'),
    entry('c-2', 'Café', '2026-12-02'),
    { ...entry('c-3', 'Café', '2026-12-01'), category: 'GROCERIES' },
  ];

  it('counts the write set of the selected chip, writes it after Guardar at the measured pace and stores no rule', async () => {
    const user = userEvent.setup();
    const sleeps: number[] = [];
    vi.spyOn(bulkTiming, 'sleep').mockImplementation(async (ms) => {
      sleeps.push(ms);
    });
    const api = await renderWithTricount(user, snapshotOf(cafes()));
    const release = holdWrites();

    await user.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button'));
    const dialog = screen.getByRole('dialog', { name: 'Categoría de «Café»' });
    const save = within(dialog).getByRole('button', { name: 'Guardar' });
    expect(within(dialog).getByRole('radio', { name: 'Todos "Café" (3)' })).toBeChecked();
    expect(save).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Compras' }));
    expect(within(dialog).getByRole('radio', { name: 'Todos "Café" (2)' })).toBeChecked();
    expect(save).toBeEnabled();
    expect(api.puts).toEqual([]);

    await user.click(within(dialog).getByRole('button', { name: 'Sin categoría' }));
    expect(within(dialog).getByRole('radio', { name: 'Todos "Café" (1)' })).toBeChecked();
    expect(api.puts).toEqual([]);

    await user.click(within(dialog).getByRole('button', { name: 'Compras' }));
    expect(within(dialog).getByRole('radio', { name: 'Todos "Café" (2)' })).toBeChecked();
    await user.click(save);

    // The first request is held: the progress sheet counts the same N the toggle showed.
    expect(await screen.findByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Guardando 1 de 2…',
    );
    expect(api.puts).toEqual([]);
    release();
    expect(await screen.findByText('2 guardados')).toBeInTheDocument();

    expect(api.puts.map((put) => put.entryId).sort()).toEqual(['c-1', 'c-2']);
    for (const put of api.puts) {
      expect(put).toMatchObject({ category: 'GROCERIES', categoryCustom: '' });
    }
    expect(sleeps).toEqual([WRITE_GAP_MS]);

    const progress = screen.getByRole('dialog');
    const buttons = within(progress).getAllByRole('button', { name: 'Cerrar' });
    await user.click(buttons[buttons.length - 1] as HTMLElement);
    await waitFor(() => {
      for (const item of screen.getAllByRole('listitem')) {
        expect(within(item).getByText('Compras')).toBeInTheDocument();
      }
    });
    const blob = localStorage.getItem('eb:tags');
    expect(blob === null || !JSON.parse(blob).state.byToken[TOKEN]?.nameRules?.cafe).toBe(true);
  });
});

describe('Todos count, failure, pause, cancel and retry (D-02, D-17, D-18)', () => {
  const lorems = () => [
    entry('x-1', 'Lorem', '2026-12-03'),
    entry('x-2', 'Lorem', '2026-12-02'),
    entry('x-3', 'Lorem', '2026-12-01'),
  ];

  // Opens the first row, selects a chip and taps Guardar; the progress sheet follows.
  async function startSave(user: ReturnType<typeof userEvent.setup>, label: string) {
    await user.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button'));
    const dialog = screen.getByRole('dialog', { name: 'Categoría de «Lorem»' });
    await user.click(within(dialog).getByRole('button', { name: label }));
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
  }

  const closeProgress = async (user: ReturnType<typeof userEvent.setup>) => {
    const buttons = within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Cerrar' });
    await user.click(buttons[buttons.length - 1] as HTMLElement);
  };

  it('counts the expenses that differ, writes exactly those and sends one request for one', async () => {
    const user = userEvent.setup();
    const entries = [
      entry('x-1', 'Lorem', '2026-12-03'),
      { ...entry('x-2', 'Lorem', '2026-12-02'), category: 'GROCERIES' },
      { ...entry('x-3', 'Lorem', '2026-12-01'), category: 'GROCERIES' },
    ];
    const api = await renderWithTricount(user, snapshotOf(entries));
    await user.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (3)' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Compras' }));
    expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (1)' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'x-1', category: 'GROCERIES', categoryCustom: '' }]),
    );
    // One expense is the single optimistic write: no progress sheet.
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('disables Guardar when the selected category leaves nothing to write', async () => {
    const user = userEvent.setup();
    render(
      <CategorySheet
        name="Lorem"
        currentId={null}
        custom={[]}
        countFor={(targetId) => (targetId === null ? 3 : 0)}
        onPick={() => {}}
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (3)' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Compras' }));
    expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (0)' })).toBeChecked();
    expect(within(dialog).getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  it('counts every expense of the name while Nueva categoría is open and creates for all of them', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(lorems()));
    await user.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button'));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Comida y bebida' }));
    expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (3)' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Nueva categoría' }));
    expect(within(dialog).getByRole('radio', { name: 'Todos "Lorem" (3)' })).toBeChecked();
    await user.type(within(dialog).getByLabelText('Nombre de la categoría'), 'Mascotas');
    await user.click(within(dialog).getByRole('button', { name: 'Crear y asignar categoría' }));

    expect(await screen.findByText('3 guardados')).toBeInTheDocument();
    expect(api.puts.map((put) => put.entryId).sort()).toEqual(['x-1', 'x-2', 'x-3']);
    for (const put of api.puts) {
      expect(put).toMatchObject({ category: 'OTHER', categoryCustom: 'Mascotas' });
    }
  });

  it('shows one failure with Reintentar, and Reintentar sends only the expense that did not land', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(lorems().slice(0, 2)));
    // The first gap opens after the first write, so the second request is the one that fails.
    let gaps = 0;
    vi.spyOn(bulkTiming, 'sleep').mockImplementation(async () => {
      gaps += 1;
      api.failPuts(503);
    });
    await startSave(user, 'Compras');

    expect(await screen.findByText('1 guardado, 1 falló')).toBeInTheDocument();
    expect(gaps).toBe(1);
    expect(api.puts).toHaveLength(1);
    const landed = api.puts[0]?.entryId;

    api.succeedPuts();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('1 guardado')).toBeInTheDocument();
    expect(api.puts).toHaveLength(2);
    expect(api.puts.map((put) => put.entryId).sort()).toEqual(['x-1', 'x-2']);
    expect(api.puts[1]?.entryId).not.toBe(landed);
  });

  it('stops at the first rate-limit answer, says so in Spanish and sends nothing after it', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(lorems()));
    let gaps = 0;
    vi.spyOn(bulkTiming, 'sleep').mockImplementation(async () => {
      gaps += 1;
      api.failPuts(429);
    });
    await startSave(user, 'Compras');

    expect(
      await screen.findByText(
        'Tricount pidió una pausa. 1 guardado; vuelve a intentarlo en unos minutos.',
      ),
    ).toBeInTheDocument();
    // The second request got the 429; the third was never sent and no gap followed.
    expect(gaps).toBe(1);
    expect(api.puts).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    expect(api.upstreamCalls().filter((call) => call.method === 'PUT')).toHaveLength(2);
  });

  it('stops the remaining writes on Detener and keeps those already done', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(lorems()));
    const release = holdWrites();
    await startSave(user, 'Compras');
    expect(await screen.findByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Guardando 1 de 3…',
    );

    // Stop while the first request is in flight, then let it finish: the sheet shows the result.
    await user.click(screen.getByRole('button', { name: 'Detener' }));
    release();
    expect(await screen.findByText('Se ha guardado 1. El resto no se ha cambiado.')).toBeVisible();
    await user.click(screen.getAllByRole('button', { name: 'Cerrar' })[1] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(api.puts).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.puts).toHaveLength(1);
    // The write that landed shows after the refresh as a stored category; the others only show it as
    // an unconfirmed (dashed) suggestion from the name's history.
    const written = api.puts[0]?.entryId;
    const items = screen.getAllByRole('listitem');
    const withCategory = items.filter((item) => {
      const pill = within(item).queryByText('Compras')?.parentElement;
      return pill != null && !pill.classList.contains('border-dashed');
    });
    expect(withCategory).toHaveLength(1);
    expect(written).toBeDefined();
  });

  it('fetches the snapshot once after the whole run, not once per expense', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(lorems()));
    const real = globalThis.fetch;
    let reads = 0;
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'GET') reads += 1;
      return real(input, init);
    });
    await startSave(user, 'Compras');
    expect(await screen.findByText('3 guardados')).toBeInTheDocument();
    await waitFor(() => expect(reads).toBe(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(reads).toBe(1);
    expect(api.puts).toHaveLength(3);
    await closeProgress(user);
  });
});

describe('Editing a category Tricount already stores (D-07, CAT-04)', () => {
  const storedPair = () => [
    { ...entry('s-1', 'Lorem', '2026-12-02'), category: 'GROCERIES' },
    { ...entry('s-2', 'Lorem', '2026-12-01'), category: 'GROCERIES' },
  ];

  it('opens the tagging sheet on the stored category and writes the new one to that expense only', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshotOf(storedPair()));

    const pill = within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button', {
      name: 'Compras, confirmada. Cambiar categoría de Lorem',
    });
    await user.click(pill);
    const dialog = screen.getByRole('dialog', { name: 'Categoría de «Lorem»' });
    expect(within(dialog).getByRole('button', { name: 'Compras' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(dialog).getByRole('button', { name: 'Ocio' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await user.click(within(dialog).getByRole('radio', { name: 'Solo este' }));
    await user.click(within(dialog).getByRole('button', { name: 'Ocio' }));

    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 's-1', category: 'ENTERTAINMENT', categoryCustom: '' }]),
    );
    const first = screen.getAllByRole('listitem')[0] as HTMLElement;
    expect(
      await within(first).findByRole('button', {
        name: 'Ocio, confirmada. Cambiar categoría de Lorem',
      }),
    ).toBeInTheDocument();
    // The other expense keeps the category Tricount stores for it.
    expect(
      within(screen.getAllByRole('listitem')[1] as HTMLElement).getByRole('button', {
        name: 'Compras, confirmada. Cambiar categoría de Lorem',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText('desde Tricount')).toBeNull();
  });
});

// D-11: a category Tricount stores but cannot take as a write target (its text is over 40 code points)
// is shown, never offered. Two 'Lorem' expenses carry the long text, 'Ipsum' has no category.
describe('a category Tricount cannot store is not assignable (D-11)', () => {
  const LONG = 'L'.padEnd(41, 'x');
  const seed = () =>
    snapshotOf([
      { ...entry('l-1', 'Lorem', '2026-12-03'), category: 'OTHER', categoryCustom: LONG },
      { ...entry('l-2', 'Lorem', '2026-12-02'), category: 'OTHER', categoryCustom: LONG },
      entry('i-1', 'Ipsum', '2026-12-01'),
    ]);
  // es.notAssignableHint, spelled out as the other copy in these tests.
  const HINT =
    'Las categorías atenuadas tienen un nombre que Tricount no admite (más de 40 caracteres), así que no se pueden asignar.';

  it('shows the long label on the expenses that carry it', async () => {
    const user = userEvent.setup();
    await renderWithTricount(user, seed());
    expect(
      within(rowNamed('Lorem')).getByRole('button', {
        name: `${LONG}, confirmada. Cambiar categoría de Lorem`,
      }),
    ).toBeInTheDocument();
  });

  it('disables its chip with the hint, and a tap sends nothing in Solo este', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, seed());
    await user.click(within(rowNamed('Ipsum')).getByRole('button'));
    const dialog = screen.getByRole('dialog');
    const chip = within(dialog).getByRole('button', { name: LONG });
    expect(chip).toBeDisabled();
    expect(chip).toHaveAccessibleDescription(HINT);
    expect(within(dialog).getByText(HINT)).toBeVisible();
    // The assignable chips stay enabled.
    expect(within(dialog).getByRole('button', { name: 'Alquiler y cargos' })).toBeEnabled();

    await user.click(within(dialog).getByRole('radio', { name: 'Solo este' }));
    await user.click(chip);
    expect(api.puts).toEqual([]);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('does not change the selection or the count in Todos', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, seed());
    await user.click(within(rowNamed('Ipsum')).getByRole('button'));
    const dialog = screen.getByRole('dialog');
    const all = within(dialog).getByRole('radio', { name: 'Todos "Ipsum" (1)' });
    expect(all).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: LONG }));
    expect(within(dialog).getByRole('radio', { name: 'Todos "Ipsum" (1)' })).toBeChecked();
    expect(chips(dialog).filter((chip) => chip.getAttribute('aria-pressed') === 'true')).toEqual(
      [],
    );
    expect(api.puts).toEqual([]);
  });

  it('shows no hint while every category is assignable', async () => {
    const user = userEvent.setup();
    await renderWithTricount(user, snapshotOf([entry('i-1', 'Ipsum', '2026-12-01')]));
    await user.click(within(rowNamed('Ipsum')).getByRole('button'));
    expect(screen.queryByText(/Las categorías atenuadas/)).toBeNull();
  });
});

// D-22 answer 1: OTHER is not offered over an expense whose Tricount entry keeps custom text.
describe('CategorySheet otherBlocked (D-22 answer 1)', () => {
  it('disables the OTHER chip with its hint and keeps Sin categoría and the other codes enabled', () => {
    render(
      <CategorySheet
        name="Lorem"
        currentId={null}
        custom={[]}
        otherBlocked={() => true}
        onPick={() => {}}
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole('dialog');
    const other = within(dialog).getByRole('button', { name: 'Otros' });
    expect(other).toBeDisabled();
    expect(other).toHaveAccessibleDescription(es.otherBlockedHint);
    expect(within(dialog).getByText(es.otherBlockedHint)).toBeVisible();
    for (const chip of chips(dialog).filter((candidate) => candidate !== other)) {
      expect(chip).toBeEnabled();
    }
    expect(chips(dialog)).toHaveLength(11);
  });

  it('blocks OTHER under Todos only: the selected chip is disabled, Guardar is disabled, and Solo este frees it', async () => {
    const user = userEvent.setup();
    render(
      <CategorySheet
        name="Lorem"
        currentId="OTHER"
        custom={[]}
        countFor={() => 2}
        otherBlocked={(scope) => scope === 'all'}
        onPick={() => {}}
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole('dialog');
    const other = () => within(dialog).getByRole('button', { name: 'Otros' });
    expect(other()).toBeDisabled();
    expect(other()).toHaveAttribute('aria-pressed', 'true');
    expect(within(dialog).getByRole('button', { name: 'Guardar' })).toBeDisabled();

    await user.click(within(dialog).getByRole('radio', { name: 'Solo este' }));
    expect(other()).toBeEnabled();
    expect(within(dialog).queryByText(es.otherBlockedHint)).toBeNull();
  });
});
