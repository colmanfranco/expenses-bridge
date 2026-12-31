import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { bulkTiming } from '../../data/bulkWrite.ts';
import type { TagsData } from '../../domain/tags.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { installTricountApi, renderApp } from '../../test-utils/tricountApi.tsx';

const TOKEN = 'tSYNTH12345';
const MASCOTAS = 'cus:00000000-0000-4000-8000-000000000001';

beforeEach(() => {
  // The real wait between bulk writes is 1.5 s; the tests skip it.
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

const base = snapshotSchema.parse(syntheticSnapshot);

function entry(
  id: string,
  description: string,
  date: string,
  category = 'UNCATEGORIZED',
): Snapshot['entries'][number] {
  return {
    id,
    date,
    description,
    typeTransaction: 'NORMAL',
    status: 'ACTIVE',
    amount: { value: '-10.00', currency: 'EUR' },
    payerUuid: 'mem-a',
    category,
    categoryCustom: '',
  };
}

function snapshotOf(entries: Snapshot['entries']): Snapshot {
  return {
    ...base,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  };
}

// Invented names that never match a keyword suggestion (02-07). 'Lorem' has two expenses, 'Ipsum' is
// tagged by an exception, 'Dolor' by a rule to a custom category, 'Sit' already has a Tricount category.
const seed = snapshotOf([
  entry('e1', 'Lorem', '2026-12-02'),
  entry('e2', 'lorém ', '2026-11-15'),
  entry('e3', 'Ipsum', '2026-12-01'),
  entry('e4', 'Dolor', '2026-12-03'),
  entry('e5', 'Sit', '2026-12-04', 'GROCERIES'),
  entry('e6', 'Amet', '2026-12-05'),
]);

const legacy: TagsData = {
  customCategories: [{ id: MASCOTAS, label: 'Mascotas', color: 'teal' }],
  nameRules: { lorem: 'std:restaurantes', dolor: MASCOTAS, sit: 'std:hogar' },
  exceptions: { e3: 'std:ocio' },
  excluded: [],
};

function seedTags(tags: TagsData) {
  useTagsStore.setState({ byToken: { [TOKEN]: tags } });
}

const banner = () => screen.queryByRole('region', { name: /aún no están en Tricount/ });

describe('PushPreview tracer (D-06)', () => {
  it('previews the push, writes the confirmed tags once and clears the local rules and exceptions', async () => {
    const user = userEvent.setup();
    seedTags(legacy);
    const api = installTricountApi({ snapshot: seed });
    renderApp(seed);

    const region = await screen.findByRole('region', { name: /aún no están en Tricount/ });
    expect(within(region).getByText('4 gastos se escribirán')).toBeInTheDocument();

    await user.click(within(region).getByRole('button', { name: 'Revisar y escribir' }));
    const dialog = screen.getByRole('dialog', { name: 'Escribir categorías en Tricount' });
    expect(within(dialog).getByText('4 gastos se escribirán')).toBeInTheDocument();
    const lines = within(dialog)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(lines).toEqual(['Ocio1', 'Restaurantes2', 'Mascotas1']);
    // Nothing is sent before the confirmation.
    expect(api.puts).toEqual([]);

    await user.click(within(dialog).getByRole('button', { name: 'Escribir en Tricount' }));
    expect(await screen.findByText('4 guardados')).toBeInTheDocument();

    expect([...api.puts].sort((a, b) => a.entryId.localeCompare(b.entryId))).toEqual([
      { entryId: 'e1', category: 'FOOD_AND_DRINK', categoryCustom: '' },
      { entryId: 'e2', category: 'FOOD_AND_DRINK', categoryCustom: '' },
      { entryId: 'e3', category: 'ENTERTAINMENT', categoryCustom: '' },
      { entryId: 'e4', category: 'OTHER', categoryCustom: 'Mascotas' },
    ]);

    // After a clean run the rules and exceptions are gone; the custom category stays (STOR-01).
    await waitFor(() => {
      const stored = useTagsStore.getState().byToken[TOKEN];
      expect(stored?.nameRules).toEqual({});
      expect(stored?.exceptions).toEqual({});
      expect(stored?.customCategories).toEqual(legacy.customCategories);
    });
    const buttons = within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Cerrar' });
    await user.click(buttons[buttons.length - 1] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(banner()).toBeNull();
  });
});
