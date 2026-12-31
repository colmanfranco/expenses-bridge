import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { bulkTiming } from '../../data/bulkWrite.ts';
import { type Category, PREDEFINED_CATEGORIES } from '../../domain/categories.ts';
import { labelKey } from '../../domain/names.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { paletteFor } from '../../domain/tricountCategory.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';
import { CategoriesScreen, DeleteDialog } from './CategoriesScreen.tsx';

const TOKEN = 'tSYNTH12345';
const snapshot = snapshotSchema.parse(syntheticSnapshot);
const ledger = normalize(snapshot);

// The synthetic ledger with the Tricount category stored on some entries (what the app reads back).
function ledgerWith(stored: Record<string, { category: string; categoryCustom?: string }>): Ledger {
  return normalize({
    ...snapshot,
    entries: snapshot.entries.map((entry) => ({
      ...entry,
      ...(stored[entry.id] === undefined ? {} : { categoryCustom: '', ...stored[entry.id] }),
    })) as Snapshot['entries'],
  });
}

// The synthetic ledger without the one text Tricount holds ('Mascotas 🐶'): no derived category, so a
// category made on this device stays the only custom one.
const plainLedger = ledgerWith({ 'e-11': { category: 'UNCATEGORIZED' } });

const PLANTAS: Category = {
  id: 'cus:00000000-0000-0000-0000-0000000000aa',
  label: 'Plantas',
  color: 'teal',
};

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderScreen(shown: Ledger = ledger) {
  return render(<CategoriesScreen token={TOKEN} ledger={shown} onClose={() => {}} />);
}

function section(name: string): HTMLElement {
  const heading = screen.getByRole('heading', { name });
  const container = heading.closest('section');
  if (!container) throw new Error(`no section ${name}`);
  return container;
}

describe('CategoriesScreen', () => {
  it('lists the 10 predefined categories without any control, and not Sin categoría', () => {
    // No custom category, so the only controls are the sheet's and the create button.
    renderScreen(plainLedger);
    const predefined = section('Predefinidas');
    expect(within(predefined).getAllByRole('listitem')).toHaveLength(10);
    for (const category of PREDEFINED_CATEGORIES) {
      expect(within(predefined).getByText(category.label)).toBeInTheDocument();
    }
    expect(within(predefined).queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('Las categorías predefinidas no se pueden eliminar.')).toBeVisible();
    expect(screen.queryByText('Sin categoría')).not.toBeInTheDocument();
    // Only the sheet's close button and the create button; the predefined rows have no controls.
    expect(
      screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent),
    ).toEqual(['Cerrar', 'Nueva categoría']);
  });

  it('counts the expenses of a category, whatever the source', () => {
    // GROCERIES and TRANSPORT are stored in Tricount; Alquiler shows the keyword suggestion RENT_AND_UTILITIES.
    renderScreen(ledgerWith({ 'e-12': { category: 'TRANSPORT' } }));
    const predefined = section('Predefinidas');
    const row = (label: string) => within(predefined).getByText(label).closest('li');
    expect(row('TRANSPORT')).toHaveTextContent('1 movimiento');
    expect(row('RENT_AND_UTILITIES')).toHaveTextContent('1 movimiento');
    expect(row('GROCERIES')).toHaveTextContent('1 movimiento');
    expect(row('INSURANCE')).toHaveTextContent('Sin movimientos');
  });

  it('shows the empty message while there are no custom categories', () => {
    renderScreen(plainLedger);
    expect(
      within(section('Personalizadas')).getByText(
        'Aún no tienes categorías personalizadas. Crea una para agrupar los gastos a tu manera.',
      ),
    ).toBeVisible();
  });

  it('returns to the list without creating anything on No crear categoría', async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole('button', { name: 'Nueva categoría' }));
    expect(screen.getByRole('button', { name: 'Crear categoría' })).toBeVisible();
    await user.type(screen.getByLabelText('Nombre de la categoría'), 'Mascotas');
    await user.click(screen.getByRole('button', { name: 'No crear categoría' }));
    expect(screen.queryByRole('button', { name: 'Crear categoría' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nueva categoría' })).toBeVisible();
    expect(useTagsStore.getState().byToken[TOKEN]).toBeUndefined();
  });

  it('creates a category with no assignment and lists it as unused', async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole('button', { name: 'Nueva categoría' }));
    expect(screen.queryByRole('group', { name: 'Color' })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Nombre de la categoría'), 'Plantas');
    await user.click(screen.getByRole('button', { name: 'Crear categoría' }));

    const custom = section('Personalizadas');
    expect(within(custom).getByText('Plantas').closest('li')).toHaveTextContent('Sin movimientos');
    expect(within(custom).queryByText(/Aún no tienes/)).not.toBeInTheDocument();
    const stored = useTagsStore.getState().byToken[TOKEN];
    expect(stored?.customCategories).toHaveLength(1);
    expect(stored?.customCategories[0]?.id).toMatch(/^cus:/);
    // The stored color is the label's palette color (D-12); no color was asked for.
    expect(stored?.customCategories[0]?.color).toBe(paletteFor(labelKey('Plantas')));
    expect(stored?.nameRules).toEqual({});
    expect(stored?.exceptions).toEqual({});
    expect(screen.queryByRole('button', { name: 'Crear categoría' })).not.toBeInTheDocument();
  });

  it('refuses a name that is taken, like the tagging sheet does', async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole('button', { name: 'Nueva categoría' }));
    await user.type(screen.getByLabelText('Nombre de la categoría'), 'rent and utilities');
    await user.click(screen.getByRole('button', { name: 'Crear categoría' }));
    expect(screen.getByText('Ya existe una categoría con ese nombre.')).toBeVisible();
    expect(useTagsStore.getState().byToken[TOKEN]).toBeUndefined();
  });

  it('renders a custom label as text, never as markup', async () => {
    const user = userEvent.setup();
    const { container } = renderScreen();
    await user.click(screen.getByRole('button', { name: 'Nueva categoría' }));
    await user.type(screen.getByLabelText('Nombre de la categoría'), '<b>x</b>');
    await user.click(screen.getByRole('button', { name: 'Crear categoría' }));
    expect(within(section('Personalizadas')).getByText('<b>x</b>')).toBeVisible();
    expect(container.querySelector('b')).toBeNull();
    expect(document.querySelector('dialog b')).toBeNull();
  });

  describe('deleting a custom category (CAT-08)', () => {
    it('keeps on Mantener categoría, and deletes the category on confirm', async () => {
      const user = userEvent.setup();
      useTagsStore.getState().createCategory(TOKEN, PLANTAS);
      renderScreen(plainLedger);
      // A category only this device knows has no expense, so deleting it sends no write.
      expect(
        within(section('Personalizadas')).getByText('Plantas').closest('li'),
      ).toHaveTextContent('Sin movimientos');

      await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Plantas»' }));
      const dialog = screen.getByRole('dialog', { name: 'Eliminar «Plantas»' });
      const before = structuredClone(useTagsStore.getState().byToken[TOKEN]);
      await user.click(within(dialog).getByRole('button', { name: 'Mantener categoría' }));
      expect(screen.queryByRole('dialog', { name: 'Eliminar «Plantas»' })).not.toBeInTheDocument();
      expect(useTagsStore.getState().byToken[TOKEN]).toEqual(before);

      await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Plantas»' }));
      await user.click(
        within(screen.getByRole('dialog', { name: 'Eliminar «Plantas»' })).getByRole('button', {
          name: 'Eliminar categoría',
        }),
      );

      const stored = useTagsStore.getState().byToken[TOKEN];
      expect(stored?.customCategories.some((c) => c.id === PLANTAS.id)).toBe(false);
      expect(screen.queryByRole('dialog', { name: 'Eliminar «Plantas»' })).not.toBeInTheDocument();
      expect(
        within(section('Personalizadas')).getByText(/Aún no tienes categorías personalizadas/),
      ).toBeVisible();
    });
  });

  describe('editing a custom category (CAT-07)', () => {
    it("shows the form filled, and renames the category, whose color stays the label's (D-12)", async () => {
      const user = userEvent.setup();
      useTagsStore.getState().createCategory(TOKEN, PLANTAS);
      renderScreen(plainLedger);
      const custom = () => section('Personalizadas');

      await user.click(screen.getByRole('button', { name: 'Editar categoría «Plantas»' }));
      expect(screen.getByLabelText('Nombre de la categoría')).toHaveValue('Plantas');
      // Renaming asks for a name only; the color is the new label's (D-12).
      expect(screen.queryByRole('group', { name: 'Color' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Descartar cambios' })).toBeVisible();

      await user.clear(screen.getByLabelText('Nombre de la categoría'));
      await user.type(screen.getByLabelText('Nombre de la categoría'), 'Animales');
      await user.click(screen.getByRole('button', { name: 'Guardar nombre' }));

      const stored = useTagsStore.getState().byToken[TOKEN];
      expect(stored?.customCategories.map((c) => c.label)).toEqual(['Animales']);
      expect(stored?.customCategories[0]?.color).toBe(paletteFor(labelKey('Animales')));
      const row = within(custom()).getByText('Animales').closest('li');
      expect(row?.querySelector(`[data-cat="${paletteFor('animales')}"]`)).not.toBeNull();
      expect(row).toHaveTextContent('Sin movimientos');
      expect(screen.queryByLabelText('Nombre de la categoría')).not.toBeInTheDocument();
    });

    it('refuses a taken name but accepts saving the unchanged label', async () => {
      const user = userEvent.setup();
      useTagsStore.getState().createCategory(TOKEN, PLANTAS);
      renderScreen();
      await user.click(screen.getByRole('button', { name: 'Editar categoría «Plantas»' }));
      await user.clear(screen.getByLabelText('Nombre de la categoría'));
      await user.type(screen.getByLabelText('Nombre de la categoría'), 'ENTERTAINMENT');
      await user.click(screen.getByRole('button', { name: 'Guardar nombre' }));
      expect(screen.getByText('Ya existe una categoría con ese nombre.')).toBeVisible();
      expect(useTagsStore.getState().byToken[TOKEN]?.customCategories[0]?.label).toBe('Plantas');

      // A name Tricount already holds as custom text is taken too.
      await user.clear(screen.getByLabelText('Nombre de la categoría'));
      await user.type(screen.getByLabelText('Nombre de la categoría'), 'mascotas');
      await user.click(screen.getByRole('button', { name: 'Guardar nombre' }));
      expect(screen.getByText('Ya existe una categoría con ese nombre.')).toBeVisible();

      await user.clear(screen.getByLabelText('Nombre de la categoría'));
      await user.type(screen.getByLabelText('Nombre de la categoría'), 'Plantas');
      await user.click(screen.getByRole('button', { name: 'Guardar nombre' }));
      expect(screen.queryByLabelText('Nombre de la categoría')).not.toBeInTheDocument();
      expect(useTagsStore.getState().byToken[TOKEN]?.customCategories).toEqual([
        { ...PLANTAS, color: paletteFor('plantas') },
      ]);
    });

    it('returns the row unchanged, with no write, on Descartar cambios', async () => {
      const user = userEvent.setup();
      const id = 'cus:00000000-0000-0000-0000-0000000000aa';
      useTagsStore.getState().createCategory(TOKEN, { id, label: 'Plantas', color: 'teal' });
      const before = structuredClone(useTagsStore.getState().byToken[TOKEN]);
      renderScreen();
      await user.click(screen.getByRole('button', { name: 'Editar categoría «Plantas»' }));
      await user.clear(screen.getByLabelText('Nombre de la categoría'));
      await user.type(screen.getByLabelText('Nombre de la categoría'), 'Otra');
      await user.click(screen.getByRole('button', { name: 'Descartar cambios' }));
      expect(screen.queryByLabelText('Nombre de la categoría')).not.toBeInTheDocument();
      expect(within(section('Personalizadas')).getByText('Plantas')).toBeVisible();
      expect(useTagsStore.getState().byToken[TOKEN]).toEqual(before);
    });

    it('never offers Editar or Eliminar on a predefined row', () => {
      renderScreen(plainLedger);
      expect(screen.queryByRole('button', { name: /^Editar categoría/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Eliminar categoría/ })).not.toBeInTheDocument();
    });
  });

  describe('delete dialog copy (CAT-08, D-04)', () => {
    it('says no expense uses the category and shows no Mover a', async () => {
      const user = userEvent.setup();
      useTagsStore.getState().createCategory(TOKEN, PLANTAS);
      renderScreen(plainLedger);
      await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Plantas»' }));
      const dialog = screen.getByRole('dialog', { name: 'Eliminar «Plantas»' });
      expect(within(dialog).getByText('Ningún movimiento usa esta categoría.')).toBeVisible();
      expect(within(dialog).queryByLabelText('Mover a')).not.toBeInTheDocument();
    });
  });

  // The dialog is rendered directly, with the number of expenses Tricount stores as the category.
  describe('Mover a in the delete dialog (CAT-08)', () => {
    const MASCOTAS = { id: 'cus:mascotas', label: 'Mascotas', color: 'teal' } as const;
    const LONG = { id: 'cus:long', label: 'L'.padEnd(41, 'x'), color: 'pink' } as const;

    function renderDialog(stored: number, onConfirm: (id: string) => void = () => {}) {
      return render(
        <DeleteDialog
          category={MASCOTAS}
          custom={[MASCOTAS, LONG]}
          stored={stored}
          onConfirm={onConfirm}
          onClose={() => {}}
        />,
      );
    }

    it('counts, offers Sin categoría first, never the deleted category, and confirms the target', async () => {
      const user = userEvent.setup();
      const confirmed: string[] = [];
      renderDialog(3, (id) => confirmed.push(id));
      const dialog = screen.getByRole('dialog', { name: 'Eliminar «Mascotas»' });
      expect(
        within(dialog).getByText('3 movimientos usan esta categoría. Se moverán a:'),
      ).toBeVisible();
      const select = within(dialog).getByLabelText('Mover a');
      expect(select).toHaveValue('none');
      expect(within(select).getAllByRole('option')[0]).toHaveTextContent('Sin categoría');
      expect(within(select).queryByRole('option', { name: 'Mascotas' })).not.toBeInTheDocument();
      await user.selectOptions(select, 'RENT_AND_UTILITIES');
      await user.click(within(dialog).getByRole('button', { name: 'Eliminar categoría' }));
      expect(confirmed).toEqual(['RENT_AND_UTILITIES']);
    });

    // D-22 answer 1: every expense of a custom category keeps its text in Tricount, which would show
    // again under OTHER.
    it('offers Sin categoría first and the codes, but never OTHER', () => {
      renderDialog(3);
      const select = within(screen.getByRole('dialog')).getByLabelText('Mover a');
      expect(within(select).getAllByRole('option')[0]).toHaveTextContent('Sin categoría');
      expect(within(select).getByRole('option', { name: 'GROCERIES' })).toBeInTheDocument();
      expect(within(select).getByRole('option', { name: 'SHOPPING' })).toBeInTheDocument();
      expect(within(select).queryByRole('option', { name: 'OTHER' })).not.toBeInTheDocument();
    });

    it('lists a category whose text Tricount refuses as a disabled option (D-11)', () => {
      renderDialog(2);
      const select = within(screen.getByRole('dialog')).getByLabelText('Mover a');
      expect(within(select).getByRole('option', { name: LONG.label })).toBeDisabled();
      expect(within(select).getByRole('option', { name: 'RENT_AND_UTILITIES' })).toBeEnabled();
    });

    it('uses the singular copy for one expense, and says how many Tricount rewrites', () => {
      renderDialog(1);
      const dialog = screen.getByRole('dialog');
      expect(
        within(dialog).getByText('1 movimiento usa esta categoría. Se moverá a:'),
      ).toBeVisible();
      expect(within(dialog).getByText('Se actualizará 1 gasto en Tricount.')).toBeVisible();
    });

    it('shows the plural count of Tricount updates', () => {
      renderDialog(3);
      expect(
        within(screen.getByRole('dialog')).getByText('Se actualizarán 3 gastos en Tricount.'),
      ).toBeVisible();
    });

    it('shows no Tricount update line when no expense uses the category', () => {
      renderDialog(0);
      expect(screen.queryByText(/en Tricount\./)).not.toBeInTheDocument();
    });
  });
});

// The synthetic snapshot has one expense ('Con adjunto') stored as OTHER with the text 'Mascotas 🐶',
// what the partner would type in the Tricount app: no category of ours matches it.
describe('a category typed in the Tricount app (tracer, D-11, D-12, SYNC-05)', () => {
  it('shows as a custom category with its label color on the pill and in Categorías, stored nowhere', async () => {
    const user = userEvent.setup();
    installTricountApi({ snapshot });
    renderApp(snapshot);
    await user.click(await screen.findByRole('radio', { name: 'Todos' }));

    const pill = await screen.findByRole('button', {
      name: 'Mascotas 🐶, confirmada. Cambiar categoría de Con adjunto',
    });
    expect(within(pill).getByText('Mascotas 🐶').parentElement).toHaveAttribute(
      'data-cat',
      paletteFor('mascotas'),
    );

    await user.click(screen.getByRole('button', { name: 'Categorías' }));
    const row = within(section('Personalizadas')).getByText('Mascotas 🐶').closest('li');
    expect(row).toHaveTextContent('1 movimiento');
    expect(row?.querySelector(`[data-cat="${paletteFor('mascotas')}"]`)).not.toBeNull();

    // Derived on every render: nothing about it reaches the device storage.
    expect(localStorage.getItem('eb:tags') ?? '').not.toContain('Mascotas');
  });
});

// Renaming a category Tricount holds rewrites the custom text of every expense that carries it (D-13,
// SYNC-05): the count comes first, nothing is written until 'Cambiar nombre'.
describe('renaming a category Tricount holds (tracer, D-13, D-17, SYNC-05)', () => {
  beforeEach(() => {
    // The real wait between bulk writes is 1.5 s; the tests skip it.
    vi.spyOn(bulkTiming, 'sleep').mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the count, then rewrites the expense in Tricount and lists the new name', async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot });
    renderApp(snapshot);
    await user.click(await screen.findByRole('button', { name: 'Categorías' }));

    await user.click(screen.getByRole('button', { name: 'Editar categoría «Mascotas 🐶»' }));
    await user.clear(screen.getByLabelText('Nombre de la categoría'));
    await user.type(screen.getByLabelText('Nombre de la categoría'), 'Animales');
    await user.click(screen.getByRole('button', { name: 'Guardar nombre' }));

    const dialog = screen.getByRole('dialog', { name: 'Cambiar el nombre a «Animales»' });
    expect(within(dialog).getByText('Se actualizará 1 gasto en Tricount.')).toBeVisible();
    expect(api.puts).toEqual([]);

    await user.click(within(dialog).getByRole('button', { name: 'Cambiar nombre' }));
    await waitFor(() =>
      expect(api.puts).toEqual([
        { entryId: 'e-11', category: 'OTHER', categoryCustom: 'Animales' },
      ]),
    );

    await waitFor(() =>
      expect(
        within(section('Personalizadas')).getByText('Animales').closest('li'),
      ).toHaveTextContent('1 movimiento'),
    );
    expect(within(section('Personalizadas')).queryByText('Mascotas 🐶')).not.toBeInTheDocument();
    expect(useTagsStore.getState().byToken[TOKEN]?.customCategories ?? []).toEqual([]);
  });
});

// Delete moves the expenses that carry the category to the target, and the device-only paths never
// reach Tricount (D-13, D-11, CAT-08).
describe('deleting and renaming around Tricount rewrites (D-13, D-17, CAT-08)', () => {
  beforeEach(() => {
    vi.spyOn(bulkTiming, 'sleep').mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function openCategories(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Categorías' }));
  }

  const customRow = (label: string) => within(section('Personalizadas')).queryByText(label);

  it('shows the count and Sin categoría, writes nothing on Mantener categoría, then moves the expense to Sin categoría', async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot });
    renderApp(snapshot);
    await openCategories(user);

    await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Mascotas 🐶»' }));
    const dialog = screen.getByRole('dialog', { name: 'Eliminar «Mascotas 🐶»' });
    expect(within(dialog).getByText('1 movimiento usa esta categoría. Se moverá a:')).toBeVisible();
    expect(within(dialog).getByLabelText('Mover a')).toHaveValue('none');
    expect(within(dialog).getByText('Se actualizará 1 gasto en Tricount.')).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: 'Mantener categoría' }));
    expect(api.puts).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Mascotas 🐶»' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Eliminar «Mascotas 🐶»' })).getByRole('button', {
        name: 'Eliminar categoría',
      }),
    );
    await waitFor(() =>
      expect(api.puts).toEqual([
        { entryId: 'e-11', category: 'UNCATEGORIZED', categoryCustom: '' },
      ]),
    );
    await waitFor(() => expect(customRow('Mascotas 🐶')).not.toBeInTheDocument());
  });

  it('moves the expense to the chosen category, as its Tricount type', async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot });
    renderApp(snapshot);
    await openCategories(user);

    await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Mascotas 🐶»' }));
    const dialog = screen.getByRole('dialog', { name: 'Eliminar «Mascotas 🐶»' });
    await user.selectOptions(within(dialog).getByLabelText('Mover a'), 'GROCERIES');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar categoría' }));
    await waitFor(() =>
      expect(api.puts).toEqual([{ entryId: 'e-11', category: 'GROCERIES', categoryCustom: '' }]),
    );
  });

  it('writes only the expenses stored as the category, never a suggestion', async () => {
    const user = userEvent.setup();
    // 'Con adjunto' has two expenses: one stored as 'Mascotas 🐶', one with no category that only
    // gets the suggestion from the name's history.
    const withSuggestion: Snapshot = {
      ...snapshot,
      entries: [
        ...snapshot.entries,
        {
          id: 'e-90',
          date: '2026-12-12 09:00:00.000000',
          description: 'Con adjunto',
          typeTransaction: 'NORMAL',
          status: 'ACTIVE',
          amount: { value: '-5.00', currency: 'EUR' },
          payerUuid: 'mem-a',
          category: 'UNCATEGORIZED',
          categoryCustom: '',
        },
      ],
    };
    const api = installTricountApi({ snapshot: withSuggestion });
    renderApp(withSuggestion);
    await openCategories(user);
    // The suggestion counts as a use on the screen, but only the stored row is rewritten.
    expect(customRow('Mascotas 🐶')?.closest('li')).toHaveTextContent('2 movimientos');

    await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Mascotas 🐶»' }));
    const dialog = screen.getByRole('dialog', { name: 'Eliminar «Mascotas 🐶»' });
    expect(within(dialog).getByText('Se actualizará 1 gasto en Tricount.')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar categoría' }));
    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0]?.entryId).toBe('e-11');
  });

  it('keeps the edit form with the typed name and writes nothing on Mantener nombre', async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot });
    renderApp(snapshot);
    await openCategories(user);

    await user.click(screen.getByRole('button', { name: 'Editar categoría «Mascotas 🐶»' }));
    await user.clear(screen.getByLabelText('Nombre de la categoría'));
    await user.type(screen.getByLabelText('Nombre de la categoría'), 'Animales');
    await user.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Cambiar el nombre a «Animales»' })).getByRole(
        'button',
        { name: 'Mantener nombre' },
      ),
    );

    expect(screen.queryByRole('dialog', { name: /Cambiar el nombre/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Nombre de la categoría')).toHaveValue('Animales');
    expect(api.puts).toEqual([]);
    expect(customRow('Mascotas 🐶')).toBeNull();
  });

  it('renames a device-only copy with the Tricount category, so it does not come back', async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot });
    useTagsStore.getState().createCategory(TOKEN, {
      id: 'cus:00000000-0000-0000-0000-0000000000bb',
      label: 'mascotas',
      color: 'teal',
    });
    renderApp(snapshot);
    await openCategories(user);
    // One row: the device-only copy is hidden behind the derived category.
    expect(within(section('Personalizadas')).getAllByRole('listitem')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Editar categoría «Mascotas 🐶»' }));
    await user.clear(screen.getByLabelText('Nombre de la categoría'));
    await user.type(screen.getByLabelText('Nombre de la categoría'), 'Animales');
    await user.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    await user.click(screen.getByRole('button', { name: 'Cambiar nombre' }));
    await waitFor(() => expect(api.puts).toHaveLength(1));

    expect(useTagsStore.getState().byToken[TOKEN]?.customCategories.map((c) => c.label)).toEqual([
      'Animales',
    ]);
    await waitFor(() =>
      expect(within(section('Personalizadas')).getAllByRole('listitem')).toHaveLength(1),
    );
    expect(customRow('Animales')).toBeInTheDocument();
  });

  it('removes a device-only copy with the Tricount category, so it does not come back', async () => {
    const user = userEvent.setup();
    const api = installTricountApi({ snapshot });
    useTagsStore.getState().createCategory(TOKEN, {
      id: 'cus:00000000-0000-0000-0000-0000000000bb',
      label: 'mascotas',
      color: 'teal',
    });
    renderApp(snapshot);
    await openCategories(user);

    await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Mascotas 🐶»' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Eliminar «Mascotas 🐶»' })).getByRole('button', {
        name: 'Eliminar categoría',
      }),
    );
    await waitFor(() => expect(api.puts).toHaveLength(1));

    expect(useTagsStore.getState().byToken[TOKEN]?.customCategories).toEqual([]);
    await waitFor(() =>
      expect(within(section('Personalizadas')).queryByText(/Mascotas|mascotas/)).toBeNull(),
    );
    expect(
      within(section('Personalizadas')).getByText(/Aún no tienes categorías personalizadas/),
    ).toBeVisible();
  });
});
