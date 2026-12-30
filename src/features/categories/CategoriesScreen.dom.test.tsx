import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { PREDEFINED_CATEGORIES } from '../../domain/categories.ts';
import { nameKey } from '../../domain/names.ts';
import { normalize } from '../../domain/normalize.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { CategoriesScreen } from './CategoriesScreen.tsx';

const TOKEN = 'tSYNTH12345';
const ledger = normalize(snapshotSchema.parse(syntheticSnapshot));

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  // After the setState: persist writes the emptied state, and a first visit has no key at all.
  localStorage.clear();
});

afterEach(cleanup);

function renderScreen() {
  return render(<CategoriesScreen token={TOKEN} ledger={ledger} onClose={() => {}} />);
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
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Cerrar',
    ]);
  });

  it('counts the expenses of a category, whatever the source', () => {
    useTagsStore.getState().assignName(TOKEN, nameKey('Alquiler'), 'std:hogar');
    renderScreen();
    const predefined = section('Predefinidas');
    const row = (label: string) => within(predefined).getByText(label).closest('li');
    expect(row('Hogar')).toHaveTextContent('1 movimiento');
    expect(row('Supermercado')).toHaveTextContent('1 movimiento');
    expect(row('Deporte')).toHaveTextContent('Sin movimientos');
  });
});
