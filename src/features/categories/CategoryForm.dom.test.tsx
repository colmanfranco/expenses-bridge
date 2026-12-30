import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { normalize } from '../../domain/normalize.ts';
import { tagsFor, useTagsStore } from '../../state/tagsStore.ts';
import { ExpenseList } from '../expenses/ExpenseList.tsx';

const TOKEN = 'tSYNTH12345';

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
  localStorage.clear();
});

afterEach(cleanup);

const ledger = normalize(snapshotSchema.parse(syntheticSnapshot));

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
