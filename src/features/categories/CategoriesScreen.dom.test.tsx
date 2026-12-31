import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { PREDEFINED_CATEGORIES } from '../../domain/categories.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { paletteFor } from '../../domain/tricountCategory.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';
import { CategoriesScreen } from './CategoriesScreen.tsx';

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

// Alquiler, Café and the entry that already carries the text 'Mascotas 🐶': three expenses of Mascotas.
const MASCOTAS_ROWS = {
  'e-02': { category: 'OTHER', categoryCustom: 'Mascotas' },
  'e-12': { category: 'OTHER', categoryCustom: 'Mascotas' },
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
    renderScreen();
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
    // Supermercado and Transporte are stored in Tricount; Alquiler shows the keyword suggestion Hogar.
    renderScreen(ledgerWith({ 'e-12': { category: 'TRANSPORT' } }));
    const predefined = section('Predefinidas');
    const row = (label: string) => within(predefined).getByText(label).closest('li');
    expect(row('Transporte')).toHaveTextContent('1 movimiento');
    expect(row('Hogar')).toHaveTextContent('1 movimiento');
    expect(row('Supermercado')).toHaveTextContent('1 movimiento');
    expect(row('Deporte')).toHaveTextContent('Sin movimientos');
  });

  it('shows the empty message while there are no custom categories', () => {
    renderScreen();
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
    await user.type(screen.getByLabelText('Nombre de la categoría'), 'Plantas');
    await user.click(screen.getByRole('button', { name: 'Crear categoría' }));

    const custom = section('Personalizadas');
    expect(within(custom).getByText('Plantas').closest('li')).toHaveTextContent('Sin movimientos');
    expect(within(custom).queryByText(/Aún no tienes/)).not.toBeInTheDocument();
    const stored = useTagsStore.getState().byToken[TOKEN];
    expect(stored?.customCategories).toHaveLength(1);
    expect(stored?.customCategories[0]?.id).toMatch(/^cus:/);
    expect(stored?.nameRules).toEqual({});
    expect(stored?.exceptions).toEqual({});
    expect(screen.queryByRole('button', { name: 'Crear categoría' })).not.toBeInTheDocument();
  });

  it('refuses a name that is taken, like the tagging sheet does', async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole('button', { name: 'Nueva categoría' }));
    await user.type(screen.getByLabelText('Nombre de la categoría'), 'hogar');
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
    function createMascotas(): string {
      const id = 'cus:00000000-0000-0000-0000-0000000000aa';
      useTagsStore.getState().createCategory(TOKEN, { id, label: 'Mascotas', color: 'teal' }, null);
      return id;
    }

    it('counts, keeps on Mantener categoría, and deletes the category on confirm', async () => {
      const user = userEvent.setup();
      const id = createMascotas();
      renderScreen(ledgerWith(MASCOTAS_ROWS));
      expect(
        within(section('Personalizadas')).getByText('Mascotas').closest('li'),
      ).toHaveTextContent('3 movimientos');

      await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Mascotas»' }));
      let dialog = screen.getByRole('dialog', { name: 'Eliminar «Mascotas»' });
      expect(
        within(dialog).getByText('3 movimientos usan esta categoría. Se moverán a:'),
      ).toBeVisible();
      const select = within(dialog).getByLabelText('Mover a');
      expect(select).toHaveValue('none');
      expect(within(select).getAllByRole('option')[0]).toHaveTextContent('Sin categoría');
      expect(within(select).queryByRole('option', { name: 'Mascotas' })).not.toBeInTheDocument();

      const before = structuredClone(useTagsStore.getState().byToken[TOKEN]);
      await user.click(within(dialog).getByRole('button', { name: 'Mantener categoría' }));
      expect(screen.queryByRole('dialog', { name: 'Eliminar «Mascotas»' })).not.toBeInTheDocument();
      expect(useTagsStore.getState().byToken[TOKEN]).toEqual(before);

      await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Mascotas»' }));
      dialog = screen.getByRole('dialog', { name: 'Eliminar «Mascotas»' });
      await user.selectOptions(within(dialog).getByLabelText('Mover a'), 'Hogar');
      await user.click(within(dialog).getByRole('button', { name: 'Eliminar categoría' }));

      // The confirm still deletes the local category only; 02.1-13 turns it into a Tricount rewrite.
      const stored = useTagsStore.getState().byToken[TOKEN];
      expect(stored?.customCategories.some((c) => c.id === id)).toBe(false);
      expect(screen.queryByRole('dialog', { name: 'Eliminar «Mascotas»' })).not.toBeInTheDocument();
      expect(
        within(section('Personalizadas')).getByText(/Aún no tienes categorías personalizadas/),
      ).toBeVisible();
    });
  });

  describe('editing a custom category (CAT-07)', () => {
    it('shows the form filled, and renames and recolors the category', async () => {
      const user = userEvent.setup();
      const id = 'cus:00000000-0000-0000-0000-0000000000aa';
      useTagsStore.getState().createCategory(TOKEN, { id, label: 'Mascotas', color: 'teal' }, null);
      renderScreen(ledgerWith(MASCOTAS_ROWS));
      const custom = () => section('Personalizadas');
      expect(within(custom()).getByText('Mascotas').closest('li')).toHaveTextContent(
        '3 movimientos',
      );

      await user.click(screen.getByRole('button', { name: 'Editar categoría «Mascotas»' }));
      expect(screen.getByLabelText('Nombre de la categoría')).toHaveValue('Mascotas');
      expect(screen.getByRole('radio', { name: 'Verde azulado' })).toBeChecked();
      expect(screen.getByRole('button', { name: 'Descartar cambios' })).toBeVisible();

      await user.clear(screen.getByLabelText('Nombre de la categoría'));
      await user.type(screen.getByLabelText('Nombre de la categoría'), 'Animales');
      await user.click(screen.getByRole('radio', { name: 'Rosa' }));
      await user.click(screen.getByRole('button', { name: 'Guardar nombre y color' }));

      const stored = useTagsStore.getState().byToken[TOKEN];
      expect(stored?.customCategories).toEqual([{ id, label: 'Animales', color: 'pink' }]);
      const row = within(custom()).getByText('Animales').closest('li');
      expect(row?.querySelector('[data-cat="pink"]')).not.toBeNull();
      // Tricount still holds the old text 'Mascotas' on those expenses, so the renamed category
      // matches none of them until the rename rewrites them there (D-13, 02.1-12 and 02.1-13).
      expect(row).toHaveTextContent('Sin movimientos');
      expect(screen.queryByLabelText('Nombre de la categoría')).not.toBeInTheDocument();
    });

    it('refuses a taken name but accepts saving the unchanged label', async () => {
      const user = userEvent.setup();
      const id = 'cus:00000000-0000-0000-0000-0000000000aa';
      useTagsStore.getState().createCategory(TOKEN, { id, label: 'Plantas', color: 'teal' }, null);
      renderScreen();
      await user.click(screen.getByRole('button', { name: 'Editar categoría «Plantas»' }));
      await user.clear(screen.getByLabelText('Nombre de la categoría'));
      await user.type(screen.getByLabelText('Nombre de la categoría'), 'Ocio');
      await user.click(screen.getByRole('button', { name: 'Guardar nombre y color' }));
      expect(screen.getByText('Ya existe una categoría con ese nombre.')).toBeVisible();
      expect(useTagsStore.getState().byToken[TOKEN]?.customCategories[0]?.label).toBe('Plantas');

      await user.clear(screen.getByLabelText('Nombre de la categoría'));
      await user.type(screen.getByLabelText('Nombre de la categoría'), 'Plantas');
      await user.click(screen.getByRole('button', { name: 'Guardar nombre y color' }));
      expect(screen.queryByLabelText('Nombre de la categoría')).not.toBeInTheDocument();
      expect(useTagsStore.getState().byToken[TOKEN]?.customCategories).toEqual([
        { id, label: 'Plantas', color: 'teal' },
      ]);
    });

    it('returns the row unchanged, with no write, on Descartar cambios', async () => {
      const user = userEvent.setup();
      const id = 'cus:00000000-0000-0000-0000-0000000000aa';
      useTagsStore.getState().createCategory(TOKEN, { id, label: 'Plantas', color: 'teal' }, null);
      const before = structuredClone(useTagsStore.getState().byToken[TOKEN]);
      renderScreen();
      await user.click(screen.getByRole('button', { name: 'Editar categoría «Plantas»' }));
      await user.clear(screen.getByLabelText('Nombre de la categoría'));
      await user.type(screen.getByLabelText('Nombre de la categoría'), 'Otra');
      await user.click(screen.getByRole('radio', { name: 'Rosa' }));
      await user.click(screen.getByRole('button', { name: 'Descartar cambios' }));
      expect(screen.queryByLabelText('Nombre de la categoría')).not.toBeInTheDocument();
      expect(within(section('Personalizadas')).getByText('Plantas')).toBeVisible();
      expect(useTagsStore.getState().byToken[TOKEN]).toEqual(before);
    });

    it('never offers Editar or Eliminar on a predefined row', () => {
      renderScreen();
      expect(screen.queryByRole('button', { name: /^Editar categoría/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Eliminar categoría/ })).not.toBeInTheDocument();
    });
  });

  describe('delete dialog copy (CAT-08, D-04)', () => {
    const id = 'cus:00000000-0000-0000-0000-0000000000aa';

    it('says no expense uses the category and shows no Mover a', async () => {
      const user = userEvent.setup();
      useTagsStore.getState().createCategory(TOKEN, { id, label: 'Plantas', color: 'teal' }, null);
      renderScreen();
      await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Plantas»' }));
      const dialog = screen.getByRole('dialog', { name: 'Eliminar «Plantas»' });
      expect(within(dialog).getByText('Ningún movimiento usa esta categoría.')).toBeVisible();
      expect(within(dialog).queryByLabelText('Mover a')).not.toBeInTheDocument();
    });

    it('uses the singular copy for one expense, counted from its Tricount text', async () => {
      const user = userEvent.setup();
      useTagsStore.getState().createCategory(TOKEN, { id, label: 'Mascotas', color: 'teal' }, null);
      renderScreen();
      await user.click(screen.getByRole('button', { name: 'Eliminar categoría «Mascotas»' }));
      const dialog = screen.getByRole('dialog', { name: 'Eliminar «Mascotas»' });
      expect(
        within(dialog).getByText('1 movimiento usa esta categoría. Se moverá a:'),
      ).toBeVisible();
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
