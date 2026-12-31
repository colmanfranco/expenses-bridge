import { MAX_CUSTOM_TEXT, type WRITABLE_CATEGORIES } from '../../shared/categoryWrite.ts';
import {
  type Category,
  isPredefinedId,
  PALETTE_IDS,
  type PaletteId,
  PREDEFINED_CATEGORIES,
  PREDEFINED_NAME_KEYS,
  UNCATEGORIZED_ID,
  UNCATEGORIZED_LABEL,
} from './categories.ts';
import {
  type CategorizedRow,
  categorizeRows,
  showsCustomText,
  storedCategoryId,
} from './categorize.ts';
import { fnv1a } from './hash.ts';
import { labelKey } from './names.ts';
import type { LedgerRow } from './normalize.ts';

// The write of a category (D-22): a predefined category is written as its own Tricount code with no
// custom text, since its id is that code; every custom category is written as OTHER with the label as
// custom text, the only shape the Tricount app displays as text (02.1-SPIKE.md "App display").
// Sin categoría is UNCATEGORIZED. No table translates between the two, so the read and the write
// cannot drift.
// Texts that read as a built-in category (its Spanish label or its code) or as Sin categoría, compared
// by labelKey. Text spelling one of them is that category, never a custom one (D-04, D-11, D-22).
const RESERVED_KEYS: ReadonlySet<string> = new Set([
  labelKey(UNCATEGORIZED_LABEL),
  ...PREDEFINED_NAME_KEYS.keys(),
]);

export type TricountCategory = {
  category: (typeof WRITABLE_CATEGORIES)[number];
  categoryCustom: string;
};

export function toTricount(categoryId: string, label: string): TricountCategory {
  if (categoryId === UNCATEGORIZED_ID) return { category: 'UNCATEGORIZED', categoryCustom: '' };
  if (isPredefinedId(categoryId)) return { category: categoryId, categoryCustom: '' };
  return { category: 'OTHER', categoryCustom: label.trim() };
}

// The colors a custom category can have: the palette minus every color a predefined category wears,
// derived from the catalog so the two cannot drift. A pill's color then says which kind it is.
const PREDEFINED_COLORS: ReadonlySet<PaletteId> = new Set(
  PREDEFINED_CATEGORIES.map((category) => category.color),
);
export const CUSTOM_PALETTE: readonly PaletteId[] = PALETTE_IDS.filter(
  (id) => !PREDEFINED_COLORS.has(id),
);

// The color of a custom category comes from its label alone (D-12), so both phones show the same one
// whoever created the category and whatever color was stored for it. Always a CUSTOM_PALETTE color.
export function paletteFor(key: string): PaletteId {
  return CUSTOM_PALETTE[fnv1a(key) % CUSTOM_PALETTE.length] as PaletteId;
}

const collator = new Intl.Collator('es');

// The custom categories Tricount itself holds (D-11, RESEARCH Pitfall 9): the custom text of every
// expense whose category the Tricount app shows as text (`showsCustomText`), so text the partner
// typed there is a category here, and leftover text under a built-in type or Sin categoría is not.
// Text that is a predefined label or 'Sin categoría' belongs to that category, and text with no letter
// or digit has nothing to compare by. Texts that differ only in case, accents, spaces or emoji are one
// category (grouped by labelKey); its label is the most frequent text, then the newest, then the
// smaller one by code point, so both phones show the same label whatever the row order. Ids are
// `cus:` + the key and live in memory only: recomputed on every render, never stored.
export function deriveCustomCategories(rows: readonly LedgerRow[]): Category[] {
  type Text = { count: number; newest: string };
  const groups = new Map<string, Map<string, Text>>();
  for (const row of rows) {
    if (row.kind !== 'expense' || !showsCustomText(row.tricount.standard)) continue;
    const text = row.tricount.custom.trim();
    const key = labelKey(text);
    if (key === '' || RESERVED_KEYS.has(key)) continue;
    const texts = groups.get(key) ?? new Map<string, Text>();
    const seen = texts.get(text) ?? { count: 0, newest: row.sortKey };
    seen.count += 1;
    if (row.sortKey > seen.newest) seen.newest = row.sortKey;
    texts.set(text, seen);
    groups.set(key, texts);
  }
  const derived: Category[] = [];
  for (const [key, texts] of groups) {
    let label = '';
    let best: Text | null = null;
    for (const [text, seen] of texts) {
      if (
        best === null ||
        seen.count > best.count ||
        (seen.count === best.count &&
          (seen.newest > best.newest || (seen.newest === best.newest && text < label)))
      ) {
        label = text;
        best = seen;
      }
    }
    derived.push({ id: `cus:${key}`, label, color: paletteFor(key) });
  }
  return derived.sort((a, b) => collator.compare(a.label, b.label));
}

// The derived list, then the categories only this device knows (created and not used by any expense
// yet, D-11): a local one whose label is already derived is the same category and is hidden, and so is
// one whose label spells a built-in name, code or Sin categoría, which is that built-in category (D-22). Every color
// is the label's, so a category made here shows the color the derived one will have (D-12).
export function mergeCustomCategories(
  derived: readonly Category[],
  local: readonly Category[],
): Category[] {
  const derivedKeys = new Set(derived.map((category) => labelKey(category.label)));
  return [
    ...derived,
    ...local
      .filter((category) => {
        const key = labelKey(category.label);
        return !derivedKeys.has(key) && !RESERVED_KEYS.has(key);
      })
      .map((category) => ({ ...category, color: paletteFor(labelKey(category.label)) })),
  ];
}

// Categorizes rows with the custom list Tricount's own text yields plus the device-only categories.
// For a fresh snapshot the derived list is recomputed from it.
export function categorizeWithDerived(
  rows: readonly LedgerRow[],
  local: readonly Category[],
): CategorizedRow[] {
  return categorizeRows(rows, {
    customCategories: mergeCustomCategories(deriveCustomCategories(rows), local),
  });
}

// Whether Tricount's write path accepts this category's text (D-11, RESEARCH A7): the two
// `categoryCustom` rules of `categoryWriteSchema`, pinned by a parity test. Predefined categories and
// device-only labels (capped at MAX_LABEL_LENGTH on creation) always pass, so only a derived label can
// fail. A category that fails is shown but not offered as a write target.
export function isAssignable(category: Pick<Category, 'id' | 'label'>): boolean {
  const text = toTricount(category.id, category.label).categoryCustom.trim();
  return [...text].length <= MAX_CUSTOM_TEXT && !/\p{Cc}/u.test(text);
}

// The writes of renaming or deleting a category (D-13): every row Tricount stores as `fromId` gets the
// pair of the target, in input order. Suggestions and rows stored as anything else are never in the
// set (D-03), and a row that already carries the exact target pair is skipped (D-17), so the count is
// the number of real writes. A rename passes the same id as source and target with the new label; a
// delete passes the move target (the label of 'none' is irrelevant).
export function rewriteForCategory(
  rows: readonly CategorizedRow[],
  fromId: string,
  toId: string,
  toLabel: string,
): (TricountCategory & { entryId: string })[] {
  const pair = toTricount(toId, toLabel);
  return rows
    .filter(
      (row) =>
        storedCategoryId(row) === fromId &&
        !(row.tricount.standard === pair.category && row.tricount.custom === pair.categoryCustom),
    )
    .map((row) => ({ entryId: row.id, ...pair }));
}
