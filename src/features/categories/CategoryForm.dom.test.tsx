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
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { bulkTiming } from '../../data/bulkWrite.ts';
import { type Category, MAX_CUSTOM_CATEGORIES } from '../../domain/categories.ts';
import { labelKey } from '../../domain/names.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { paletteFor } from '../../domain/tricountCategory.ts';
import { tagsFor, useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';
import { ExpenseList } from '../expenses/ExpenseList.tsx';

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

// Renders the real App over the in-memory Tricount and opens the Todos list.
async function renderWithTricount(user: ReturnType<typeof userEvent.setup>, seed: Snapshot) {
  const api = installTricountApi({ snapshot: seed });
  renderApp(seed);
  await user.click(await screen.findByRole('radio', { name: 'Todos' }));
  return api;
}

// Invented names that must never match a keyword suggestion (02-07).
const loremEntries = [
  entry('e1', 'Lorem', '2026-12-02'),
  entry('e2', 'lorém ', '2026-11-15'),
  entry('e3', 'Ipsum', '2026-12-01'),
];

function rowNamed(name: string): HTMLElement {
  const item = screen
    .getAllByRole('listitem')
    .find((li) => within(li).queryAllByText(name).length > 0);
  if (!item) throw new Error(`no row named ${name}`);
  return item;
}

function pillOf(row: HTMLElement): HTMLElement {
  return within(row).getByRole('button', { name: /Cambiar categoría de/ });
}

// The swatch next to the name field: the color the current name will get (D-12).
function previewOf(dialog: HTMLElement): HTMLElement | null {
  return dialog.querySelector<HTMLElement>('form span[data-cat]');
}

async function openNewCategoryForm(user: ReturnType<typeof userEvent.setup>, rowName: string) {
  await user.click(pillOf(rowNamed(rowName)));
  const dialog = screen.getByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Nueva categoría' }));
  return dialog;
}

describe('CategoryForm in the tagging sheet', () => {
  it('creates a custom category from a row, writes it to the name, stores it and offers it next time', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshot);
    const dialog = await openNewCategoryForm(user, 'Alquiler');

    const input = within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' });
    expect(input).toHaveFocus();
    // The form asks for a name only (D-12): no color group, no color radios.
    expect(within(dialog).queryByRole('group', { name: 'Color' })).toBeNull();
    expect(within(dialog).queryAllByRole('radio', { name: /Rojo|Verde|Índigo|Rosa/ })).toEqual([]);
    expect(previewOf(dialog)).toBeNull();

    await user.click(within(dialog).getByRole('button', { name: 'Crear y asignar categoría' }));
    expect(within(dialog).getByText('Escribe un nombre para la categoría.')).toBeInTheDocument();
    expect(tagsFor(useTagsStore.getState().byToken, TOKEN).customCategories).toEqual([]);

    await user.type(input, 'Plantas');
    // The preview shows the color the name will get; it follows the text.
    expect(previewOf(dialog)).toHaveAttribute('data-cat', paletteFor(labelKey('Plantas')));
    await user.click(within(dialog).getByRole('button', { name: 'Crear y asignar categoría' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    const pill = within(rowNamed('Alquiler')).getByText('Plantas').parentElement as HTMLElement;
    // A category's color is its label's, wherever it was made (D-12).
    expect(pill).toHaveAttribute('data-cat', paletteFor(labelKey('Plantas')));
    const stored = tagsFor(useTagsStore.getState().byToken, TOKEN);
    expect(stored.customCategories).toHaveLength(1);
    const created = stored.customCategories[0];
    expect(created).toMatchObject({ label: 'Plantas', color: paletteFor(labelKey('Plantas')) });
    expect(created?.id).toMatch(/^cus:[0-9a-f-]{36}$/);
    // Todos writes the category to the expense in Tricount and stores no name rule (D-01).
    expect(stored.nameRules).toEqual({});
    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'e-02', category: 'OTHER', categoryCustom: 'Plantas' }]),
    );

    // The expense Tricount already holds as 'Mascotas 🐶' keeps its own derived category, untouched.
    const written = rowNamed('Con adjunto');
    expect(
      within(written).getByRole('button', {
        name: 'Mascotas 🐶, confirmada. Cambiar categoría de Con adjunto',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText('desde Tricount')).toBeNull();

    // Offered next time, after the predefined ones (another row opens it): the derived categories
    // are Tricount's, the device-only list adds what no expense uses yet, so 'Plantas' is one now.
    await user.click(pillOf(rowNamed('Café')));
    const reopened = screen.getByRole('dialog');
    const labels = within(reopened)
      .getAllByRole('button')
      .filter((button) => button.hasAttribute('aria-pressed'))
      .map((button) => button.textContent);
    expect(labels.slice(-3)).toEqual(['Otros', 'Mascotas 🐶', 'Plantas']);

    // Survives a reload.
    await useTagsStore.persist.rehydrate();
    const reloaded = tagsFor(useTagsStore.getState().byToken, TOKEN);
    expect(reloaded.customCategories).toEqual([created]);
  });
});

describe('CategoryForm validation and scope', () => {
  async function submit(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
    await user.click(within(dialog).getByRole('button', { name: 'Crear y asignar categoría' }));
  }

  function customCount(): number {
    return tagsFor(useTagsStore.getState().byToken, TOKEN).customCategories.length;
  }

  it('refuses a name that exists, ignoring case, accents and emoji, and creates nothing', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openNewCategoryForm(user, 'Alquiler');
    const input = within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' });
    await user.type(input, 'ócio 🎉');
    await submit(user, dialog);
    expect(within(dialog).getByText('Ya existe una categoría con ese nombre.')).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(customCount()).toBe(0);
  });

  it('refuses Sin categoría as taken', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openNewCategoryForm(user, 'Alquiler');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' }),
      'sin categoria',
    );
    await submit(user, dialog);
    expect(within(dialog).getByText('Ya existe una categoría con ese nombre.')).toBeInTheDocument();
    expect(customCount()).toBe(0);
  });

  it('refuses 41 characters pasted past maxLength', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openNewCategoryForm(user, 'Alquiler');
    const input = within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' });
    fireEvent.change(input, { target: { value: 'a'.repeat(41) } });
    await submit(user, dialog);
    expect(within(dialog).getByText('Máximo 40 caracteres.')).toBeInTheDocument();
    expect(customCount()).toBe(0);
  });

  it('shows no color preview while the name has no letter or digit', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openNewCategoryForm(user, 'Alquiler');
    const input = within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' });
    await user.type(input, '🎉');
    expect(previewOf(dialog)).toBeNull();
    await user.type(input, 'Plantas');
    expect(previewOf(dialog)).toHaveAttribute('data-cat', paletteFor(labelKey('🎉Plantas')));
  });

  it('clears the message once the text is fixed', async () => {
    const user = userEvent.setup();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openNewCategoryForm(user, 'Alquiler');
    await submit(user, dialog);
    expect(within(dialog).getByText('Escribe un nombre para la categoría.')).toBeInTheDocument();
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' }),
      'Mascotas',
    );
    expect(within(dialog).queryByText('Escribe un nombre para la categoría.')).toBeNull();
  });

  it('refuses a new category when the stored cap is reached', async () => {
    const user = userEvent.setup();
    const full = Array.from({ length: MAX_CUSTOM_CATEGORIES }, (_, i) => ({
      id: `cus:${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`,
      label: `Categoría ${i}`,
      color: 'teal',
    }));
    localStorage.setItem(
      'eb:tags',
      JSON.stringify({
        state: {
          byToken: {
            [TOKEN]: { customCategories: full, nameRules: {}, exceptions: {}, excluded: [] },
          },
        },
        version: 1,
      }),
    );
    await useTagsStore.persist.rehydrate();
    renderAll(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openNewCategoryForm(user, 'Alquiler');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' }),
      'Una más',
    );
    await submit(user, dialog);
    expect(
      within(dialog).getByText('Ya tienes el máximo de 100 categorías propias.'),
    ).toBeInTheDocument();
    expect(customCount()).toBe(MAX_CUSTOM_CATEGORIES);
  });

  it('keeps one category when the same label is submitted again', async () => {
    const user = userEvent.setup();
    const api = await renderWithTricount(user, snapshot);
    let dialog = await openNewCategoryForm(user, 'Alquiler');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' }),
      'Plantas',
    );
    await submit(user, dialog);
    expect(customCount()).toBe(1);
    await waitFor(() => expect(api.puts).toHaveLength(1));

    // Alquiler is written to Tricount and locked now, so another row opens the form again.
    dialog = await openNewCategoryForm(user, 'Café');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' }),
      'Plantas',
    );
    await submit(user, dialog);
    expect(within(dialog).getByText('Ya existe una categoría con ese nombre.')).toBeInTheDocument();
    expect(customCount()).toBe(1);
    expect(api.puts).toHaveLength(1);
  });

  it('offers a category made on this device before any expense uses it, and shows one category once an expense carries it (D-11)', async () => {
    const user = userEvent.setup();
    const created: Category = {
      id: 'cus:00000000-0000-4000-8000-000000000001',
      label: 'Plantas',
      color: 'teal',
    };
    useTagsStore.getState().createCategory(TOKEN, created, null);
    const api = await renderWithTricount(user, snapshot);
    const chips = (dialog: HTMLElement) =>
      within(dialog)
        .getAllByRole('button')
        .filter((button) => button.hasAttribute('aria-pressed'))
        .map((button) => button.textContent);

    await user.click(pillOf(rowNamed('Alquiler')));
    let dialog = screen.getByRole('dialog');
    expect(chips(dialog).filter((label) => label === 'Plantas')).toHaveLength(1);
    await user.click(within(dialog).getByRole('radio', { name: 'Solo este' }));
    await user.click(within(dialog).getByRole('button', { name: 'Plantas' }));
    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'e-02', category: 'OTHER', categoryCustom: 'Plantas' }]),
    );

    // The expense now carries the text: the derived category takes the device-only one's place.
    await user.click(pillOf(rowNamed('Café')));
    dialog = screen.getByRole('dialog');
    expect(chips(dialog).filter((label) => label === 'Plantas')).toHaveLength(1);
    expect(tagsFor(useTagsStore.getState().byToken, TOKEN).customCategories).toEqual([created]);
  });

  it('with Solo este keeps the category on this device and writes it to that row only', async () => {
    const user = userEvent.setup();
    const seed: Snapshot = {
      ...snapshot,
      entries: loremEntries,
      diagnostics: { dropped: 0, totalUpstreamEntries: loremEntries.length },
    };
    const api = installTricountApi({ snapshot: seed });
    renderApp(seed);
    await user.click(await screen.findByRole('radio', { name: 'Todos' }));
    await user.click(
      screen.getAllByRole('button', { name: /Cambiar categoría de Lorem/ })[0] as HTMLElement,
    );
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Solo este' }));
    await user.click(within(dialog).getByRole('button', { name: 'Nueva categoría' }));
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' }),
      'Mascotas',
    );
    await submit(user, dialog);

    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'e1', category: 'OTHER', categoryCustom: 'Mascotas' }]),
    );
    const stored = tagsFor(useTagsStore.getState().byToken, TOKEN);
    expect(stored.customCategories[0]?.label).toBe('Mascotas');
    expect(stored.nameRules).toEqual({});
    expect(stored.exceptions).toEqual({});
    expect(await within(rowNamed('Lorem')).findByText('Mascotas')).toBeInTheDocument();
    // The other expense of the name was not written (one PUT above); it only shows the new category
    // as an unconfirmed suggestion from the name's Tricount history (D-03, D-05).
    const sibling = within(rowNamed('lorém')).getByText('Mascotas').parentElement as HTMLElement;
    expect(sibling).toHaveClass('border-dashed');
    expect(api.puts).toHaveLength(1);
  });

  it('offers no Nueva categoría chip in the review draft sheet', async () => {
    const user = userEvent.setup();
    renderAll(
      <ExpenseList
        ledger={inline([entry('x-1', 'Mercadona', '2026-12-05 10:00:00.000000')])}
        token={TOKEN}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Revisar sugerencias pendientes' }));
    const review = screen.getByRole('dialog', { name: 'Revisar sugerencias' });
    await user.click(
      within(review).getByRole('button', { name: /Cambiar categoría de Mercadona/ }),
    );
    const draft = screen.getByRole('dialog', { name: 'Categoría de «Mercadona»' });
    expect(within(draft).queryByRole('button', { name: 'Nueva categoría' })).toBeNull();
    expect(within(draft).getAllByRole('button').length).toBeGreaterThan(5);
  });

  it('keeps the store itself from writing a label the schema would not load back', () => {
    const make = (n: number, label: string) => ({
      id: `cus:${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`,
      label,
      color: 'teal' as const,
    });
    const { createCategory } = useTagsStore.getState();
    createCategory(TOKEN, make(1, 'Mascotas'), null);
    createCategory(TOKEN, make(2, ' MASCOTAS '), null);
    createCategory(TOKEN, make(3, 'a'.repeat(41)), null);
    createCategory(TOKEN, make(4, 'Ocio'), null);
    expect(customCount()).toBe(1);
  });
});
