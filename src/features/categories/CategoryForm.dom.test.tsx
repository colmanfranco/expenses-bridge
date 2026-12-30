import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { MAX_CUSTOM_CATEGORIES } from '../../domain/categories.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { tagsFor, useTagsStore } from '../../state/tagsStore.ts';
import { ExpenseList } from '../expenses/ExpenseList.tsx';

const TOKEN = 'tSYNTH12345';

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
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

// Invented names that must never match a keyword suggestion (02-07).
const loremLedger = inline([
  entry('e1', 'Lorem', '2026-12-02'),
  entry('e2', 'lorém ', '2026-11-15'),
  entry('e3', 'Ipsum', '2026-12-01'),
]);

const COLOR_NAMES = [
  'Rojo',
  'Naranja',
  'Ámbar',
  'Lima',
  'Verde',
  'Verde azulado',
  'Cian',
  'Azul',
  'Índigo',
  'Morado',
  'Rosa',
  'Marrón',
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

async function openNewCategoryForm(user: ReturnType<typeof userEvent.setup>, rowName: string) {
  await user.click(pillOf(rowNamed(rowName)));
  const dialog = screen.getByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Nueva categoría' }));
  return dialog;
}

describe('CategoryForm in the tagging sheet', () => {
  it('creates a custom category from a row, applies it to the name, stores it and offers it next time', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openNewCategoryForm(user, 'Alquiler');

    const input = within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' });
    expect(input).toHaveFocus();
    const colors = within(within(dialog).getByRole('group', { name: 'Color' })).getAllByRole(
      'radio',
    );
    expect(colors.map((radio) => radio.getAttribute('aria-label'))).toEqual(COLOR_NAMES);
    expect(within(dialog).getByRole('radio', { name: 'Verde azulado' })).toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Crear y asignar categoría' }));
    expect(within(dialog).getByText('Escribe un nombre para la categoría.')).toBeInTheDocument();
    expect(tagsFor(useTagsStore.getState().byToken, TOKEN).customCategories).toEqual([]);

    await user.type(input, 'Mascotas');
    await user.click(within(dialog).getByRole('radio', { name: 'Índigo' }));
    await user.click(within(dialog).getByRole('button', { name: 'Crear y asignar categoría' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    const pill = within(rowNamed('Alquiler')).getByText('Mascotas').parentElement as HTMLElement;
    expect(pill).toHaveAttribute('data-cat', 'indigo');
    const stored = tagsFor(useTagsStore.getState().byToken, TOKEN);
    expect(stored.customCategories).toHaveLength(1);
    const created = stored.customCategories[0];
    expect(created).toMatchObject({ label: 'Mascotas', color: 'indigo' });
    expect(created?.id).toMatch(/^cus:[0-9a-f-]{36}$/);
    expect(stored.nameRules.alquiler).toBe(created?.id);

    // Tricount's custom text 'Mascotas 🐶' now matches the live label and locks that entry (D-04).
    const locked = rowNamed('Con adjunto');
    expect(within(locked).getByText('Mascotas')).toBeInTheDocument();
    expect(within(locked).getByText('desde Tricount')).toBeInTheDocument();

    // Offered next time, after the predefined ones.
    await user.click(pillOf(rowNamed('Alquiler')));
    const reopened = screen.getByRole('dialog');
    const labels = within(reopened)
      .getAllByRole('button')
      .filter((button) => button.hasAttribute('aria-pressed'))
      .map((button) => button.textContent);
    expect(labels.at(-1)).toBe('Mascotas');
    expect(labels.at(-2)).toBe('Otros');

    // Survives a reload.
    await useTagsStore.persist.rehydrate();
    const reloaded = tagsFor(useTagsStore.getState().byToken, TOKEN);
    expect(reloaded.customCategories).toEqual([created]);
    expect(reloaded.nameRules.alquiler).toBe(created?.id);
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
    render(<ExpenseList ledger={ledger} token={TOKEN} />);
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
    render(<ExpenseList ledger={ledger} token={TOKEN} />);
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
    render(<ExpenseList ledger={ledger} token={TOKEN} />);
    const dialog = await openNewCategoryForm(user, 'Alquiler');
    const input = within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' });
    fireEvent.change(input, { target: { value: 'a'.repeat(41) } });
    await submit(user, dialog);
    expect(within(dialog).getByText('Máximo 40 caracteres.')).toBeInTheDocument();
    expect(customCount()).toBe(0);
  });

  it('clears the message once the text is fixed', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} token={TOKEN} />);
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
    render(<ExpenseList ledger={ledger} token={TOKEN} />);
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
    render(<ExpenseList ledger={ledger} token={TOKEN} />);
    let dialog = await openNewCategoryForm(user, 'Alquiler');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' }),
      'Mascotas',
    );
    await submit(user, dialog);
    expect(customCount()).toBe(1);

    dialog = await openNewCategoryForm(user, 'Alquiler');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' }),
      'Mascotas',
    );
    await submit(user, dialog);
    expect(within(dialog).getByText('Ya existe una categoría con ese nombre.')).toBeInTheDocument();
    expect(customCount()).toBe(1);
  });

  it('with Solo este makes the category an exception for that row only', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={loremLedger} token={TOKEN} />);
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

    const stored = tagsFor(useTagsStore.getState().byToken, TOKEN);
    const created = stored.customCategories[0];
    expect(created?.label).toBe('Mascotas');
    expect(stored.nameRules).toEqual({});
    expect(stored.exceptions).toEqual({ e1: created?.id });
    expect(within(rowNamed('lorém')).queryByText('Mascotas')).toBeNull();
    expect(within(rowNamed('Lorem')).getByText('Mascotas')).toBeInTheDocument();
  });

  it('from the group view writes the name rule for the group', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={loremLedger} token={TOKEN} />);
    await user.click(screen.getByRole('radio', { name: 'Por nombre' }));
    await user.click(screen.getByRole('button', { name: /Sin categoría.*Lorem/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('radio', { name: 'Solo este' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Nueva categoría' }));
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Nombre de la categoría' }),
      'Mascotas',
    );
    await submit(user, dialog);

    const stored = tagsFor(useTagsStore.getState().byToken, TOKEN);
    expect(stored.nameRules).toEqual({ lorem: stored.customCategories[0]?.id });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('offers no Nueva categoría chip in the review draft sheet', async () => {
    const user = userEvent.setup();
    render(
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
