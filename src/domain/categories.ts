import type { WRITABLE_CATEGORIES } from '../../shared/categoryWrite.ts';
import { labelKey } from './names.ts';

// Category catalog (CAT-01, D-22). The predefined categories are Tricount's own built-in categories,
// 1-to-1: the id is Tricount's code, read from and written to Tricount as it is, so no table
// translates between the two. The label is only the Spanish name the UI shows. Colors are code
// constants; custom categories (02-11) share the same `Category` type with a `cus:` id.

// Every color a category can have. The first twelve are the original palette; the last eight were
// added for custom categories only, so that, with lime and teal, a custom category never needs a color
// a predefined one wears (CUSTOM_PALETTE in tricountCategory.ts is the palette minus those). Each is
// white text on its color at the contrast ratio in index.css.
export const PALETTE_IDS = [
  'red',
  'orange',
  'amber',
  'lime',
  'green',
  'teal',
  'cyan',
  'blue',
  'indigo',
  'purple',
  'pink',
  'stone',
  'navy',
  'fuchsia',
  'brown',
  'olive',
  'maroon',
  'charcoal',
  'ocean',
  'violet',
] as const;

export type PaletteId = (typeof PALETTE_IDS)[number];

export type Category = { id: string; label: string; color: PaletteId };

// Reserved target for an explicit "Sin categoría" (D-16). It is never a manageable category.
export const UNCATEGORIZED_ID = 'none';

// Every writable Tricount value but UNCATEGORIZED, which is the reserved 'Sin categoría'
// (UNCATEGORIZED_ID). Typed from the proxy allowlist, so the compiler checks each id against it.
export type PredefinedId = Exclude<(typeof WRITABLE_CATEGORIES)[number], 'UNCATEGORIZED'>;

export const PREDEFINED_CATEGORIES: readonly (Category & { id: PredefinedId })[] = [
  { id: 'GROCERIES', label: 'Compras', color: 'green' },
  { id: 'FOOD_AND_DRINK', label: 'Comida y bebida', color: 'orange' },
  { id: 'TRANSPORT', label: 'Transporte', color: 'blue' },
  { id: 'TRAVEL', label: 'Viajes', color: 'cyan' },
  { id: 'ENTERTAINMENT', label: 'Ocio', color: 'purple' },
  { id: 'HEALTHCARE', label: 'Salud', color: 'red' },
  { id: 'RENT_AND_UTILITIES', label: 'Alquiler y cargos', color: 'amber' },
  { id: 'SHOPPING', label: 'Shopping', color: 'pink' },
  { id: 'INSURANCE', label: 'Seguros', color: 'indigo' },
  { id: 'OTHER', label: 'Otros', color: 'stone' },
];

const PREDEFINED_IDS: ReadonlySet<string> = new Set(
  PREDEFINED_CATEGORIES.map((category) => category.id),
);

// labelKey of each name text can use to spell a predefined category -> its id: the Spanish label and
// the Tricount code (what a previous build wrote as custom text), so text spelling either one belongs
// to that category and is refused as a custom label. The code key is the code with its underscores
// read as spaces ('food and drink').
export const PREDEFINED_NAME_KEYS: ReadonlyMap<string, string> = new Map(
  PREDEFINED_CATEGORIES.flatMap((category) => [
    [labelKey(category.label), category.id] as const,
    [labelKey(category.id), category.id] as const,
  ]),
);

// The only bridge to Tricount: a value is a predefined category when it is one of the ten codes. A
// Set lookup, so prototype names ('constructor', '__proto__') are never one.
export function isPredefinedId(id: string): id is PredefinedId {
  return PREDEFINED_IDS.has(id);
}

// Bounds of a custom category, the same ones the stored schema enforces (tagsDataSchema): whatever
// the writer produces, the validator accepts. The label is counted in code points.
export const MAX_LABEL_LENGTH = 40;
export const MAX_CUSTOM_CATEGORIES = 100;

// Text of the reserved explicit-none chip. The domain does not import es.ts, which keeps its own
// copy of the same text (`es.uncategorized`).
export const UNCATEGORIZED_LABEL = 'Sin categoría';

// Predefined first, then custom in stored order.
export function allCategories(custom: readonly Category[]): Category[] {
  return [...PREDEFINED_CATEGORIES, ...custom];
}

export type LabelError = 'empty' | 'too-long' | 'taken' | 'limit';

// Why a custom label cannot be used, or null. A label with no letter or digit (only emoji or
// punctuation) counts as empty: it has nothing to compare by (labelKey, D-04). 'taken' is by labelKey
// against the predefined labels and codes, the reserved 'Sin categoría' (D-16) and every custom label except
// `exceptId` (the category being edited), so the Tricount custom-text match stays deterministic.
// Without `exceptId` the label is for a new category, which the stored schema caps in number.
export function validateCategoryLabel(
  label: string,
  custom: readonly Category[],
  exceptId?: string,
): LabelError | null {
  const trimmed = label.trim();
  const key = labelKey(trimmed);
  if (key === '') return 'empty';
  if ([...trimmed].length > MAX_LABEL_LENGTH) return 'too-long';
  const taken =
    PREDEFINED_NAME_KEYS.has(key) ||
    [
      UNCATEGORIZED_LABEL,
      ...custom.filter((category) => category.id !== exceptId).map((category) => category.label),
    ].some((existing) => labelKey(existing) === key);
  if (taken) return 'taken';
  if (exceptId === undefined && custom.length >= MAX_CUSTOM_CATEGORIES) return 'limit';
  return null;
}

// Null for the reserved 'none' id and for any id that is not a category.
export function categoryById(id: string, custom: readonly Category[]): Category | null {
  return allCategories(custom).find((category) => category.id === id) ?? null;
}

// Every id a rule or exception may point to: 'none' plus each predefined and custom id.
export function knownCategoryIds(custom: readonly Category[]): ReadonlySet<string> {
  return new Set([UNCATEGORIZED_ID, ...allCategories(custom).map((category) => category.id)]);
}
