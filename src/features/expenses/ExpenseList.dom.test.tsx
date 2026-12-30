import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { EMPTY_TAGS, type TagsData } from '../../domain/tags.ts';
import { useTags, useTagsStore } from '../../state/tagsStore.ts';
import { ExpenseList } from './ExpenseList.tsx';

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
    render(<ExpenseList ledger={ledger} token={TOKEN} />);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['diciembre 2026 · 535,50\u00a0€', 'noviembre 2026 · 395,00\u00a0€']);
  });

  it('switches to one flat list by amount with Importe and back with Fecha', async () => {
    const user = userEvent.setup();
    render(<ExpenseList ledger={ledger} token={TOKEN} />);
    // queryBy + not.toBeNull keeps the failure message on one line, which RED-evidence parsing needs.
    const date = screen.queryByRole('button', { name: 'Fecha' }) as HTMLElement;
    expect(date).not.toBeNull();
    const amount = screen.queryByRole('button', { name: 'Importe' }) as HTMLElement;
    expect(amount).not.toBeNull();
    expect(date).toHaveAttribute('aria-pressed', 'true');
    expect(amount).toHaveAttribute('aria-pressed', 'false');

    await user.click(amount);
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    expect(amount).toHaveAttribute('aria-pressed', 'true');
    expect(date).toHaveAttribute('aria-pressed', 'false');
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(ledger.rows.length);
    expect(within(rows[0] as HTMLElement).getByText('Alquiler')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getAllByText('Supermercado')[0]).toBeInTheDocument();
    // The income row (a negative amount in the money-out convention) sorts last.
    expect(within(rows.at(-1) as HTMLElement).getByText('Nómina compartida')).toBeInTheDocument();

    await user.click(date);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    expect(date).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the name in bold with the date and payer underneath', () => {
    render(<ExpenseList ledger={ledger} token={TOKEN} />);
    const row = rowNamed('Alquiler');
    expect(within(row).getByText('Alquiler')).toHaveClass('font-semibold');
    expect(within(row).getByText('1 dic · pagó Persona B')).toBeInTheDocument();
    expect(within(row).getByText(/^507,00\s€$/)).toBeInTheDocument();
  });

  it('greys income, settle-up and not-counted rows and badges them', () => {
    render(<ExpenseList ledger={ledger} token={TOKEN} />);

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
    const { container } = render(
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
    render(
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
    render(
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
});
