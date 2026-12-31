import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Snapshot, snapshotSchema } from '../../../shared/snapshot.ts';
import syntheticSnapshot from '../../../tests/fixtures/synthetic-snapshot.json';
import type { InsightFilters } from '../../domain/insights.ts';
import { EMPTY_INSIGHT_FILTERS } from '../../domain/insights.ts';
import { type Ledger, normalize } from '../../domain/normalize.ts';
import { es } from '../../i18n/es.ts';
import { useTagsStore } from '../../state/tagsStore.ts';
import { InsightsPage } from './InsightsPage.tsx';

const TOKEN = 'tSYNTH12345';
const TODAY = '2026-12-15';

const snapshot = snapshotSchema.parse(syntheticSnapshot);

function inline(entries: Snapshot['entries']): Ledger {
  return normalize({
    ...snapshot,
    entries,
    diagnostics: { dropped: 0, totalUpstreamEntries: entries.length },
  });
}

const entry = (
  id: string,
  value: string,
  payerUuid: string,
  category = 'GROCERIES',
): Snapshot['entries'][number] => ({
  id,
  date: '2026-12-02 10:00:00.000000',
  description: `Gasto ${id}`,
  typeTransaction: 'NORMAL',
  status: 'ACTIVE',
  amount: { value, currency: 'EUR' },
  payerUuid,
  category,
  categoryCustom: '',
});

function page(ledger: Ledger, filters: InsightFilters = EMPTY_INSIGHT_FILTERS) {
  return (
    <InsightsPage
      ledger={ledger}
      token={TOKEN}
      draft={filters}
      applied={filters}
      onDraft={() => {}}
      onApply={() => {}}
      onClear={() => {}}
      onDrill={() => {}}
      today={TODAY}
    />
  );
}

function card() {
  const section = screen.getByRole('heading', { name: es.payerTitle }).closest('section');
  if (section === null) throw new Error('no payer card');
  return section;
}

// jest-dom collapses every whitespace run, the non-breaking spaces of es-ES included.
const ws = (text: string) => text.replace(/\s+/g, ' ');

beforeEach(() => {
  useTagsStore.setState({ byToken: {} });
  localStorage.clear();
});

afterEach(cleanup);

describe('Pagado por rows (INS-03, D-12)', () => {
  const ledger = inline([entry('a', '-712.34', 'mem-a'), entry('b', '-515.86', 'mem-b')]);

  it('lists the payers largest first with share and amount', () => {
    render(page(ledger));
    const items = within(card()).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(ws('Persona A58 % · 712,34 €'));
    expect(items[1]).toHaveTextContent(ws('Persona B42 % · 515,86 €'));
  });

  it('prints amounts that add up to the Total tile', () => {
    render(page(ledger));
    const printed = within(card())
      .getAllByRole('listitem')
      .reduce(
        (sum, item) =>
          sum + Number(/· (\S+)\s€/.exec(item.textContent ?? '')?.[1]?.replace(/\D/g, '')),
        0,
      );
    expect(printed).toBe(122820);
    expect(screen.getByText(es.statTotal).parentElement).toHaveTextContent(ws('1.228,20 €'));
  });

  it('draws one split segment per payer in ink styles, never a category color', () => {
    const { container } = render(page(ledger));
    const segments = container.querySelectorAll('[data-split]');
    expect(segments).toHaveLength(2);
    expect(segments[0]).toHaveClass('bg-gray-900');
    expect((segments[1] as HTMLElement).style.backgroundImage).toContain(
      'repeating-linear-gradient',
    );
    expect(card().querySelector('[data-cat]')).toBeNull();
  });
});

describe('one payer (zero-one-many)', () => {
  it('reads 100 % on the payer row, with one split segment and a single category at 100 %', () => {
    const { container } = render(
      page(inline([entry('a', '-60.00', 'mem-a'), entry('b', '-40.00', 'mem-a')])),
    );
    expect(within(card()).getByRole('listitem')).toHaveTextContent(ws('Persona A100 % · 100,00 €'));
    expect(container.querySelectorAll('[data-split]')).toHaveLength(1);
    const categories = screen.getByRole('heading', { name: es.categoryTitle }).closest('section');
    if (categories === null) throw new Error('no category card');
    const rows = within(categories).getAllByRole('button');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent(ws('100 %'));
  });
});
