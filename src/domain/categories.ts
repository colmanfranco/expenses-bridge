import { labelKey } from './names.ts';

// Category catalog (CAT-01). Labels and colors of the predefined categories are code constants;
// custom categories (02-11) share the same `Category` type with a `cus:` id.

// Order of the color picker in the UI-SPEC.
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
] as const;

export type PaletteId = (typeof PALETTE_IDS)[number];

export type Category = { id: string; label: string; color: PaletteId };

// Reserved target for an explicit "Sin categoría" (D-16). It is never a manageable category.
export const UNCATEGORIZED_ID = 'none';

export const PREDEFINED_CATEGORIES: readonly Category[] = [
  { id: 'std:transporte', label: 'Transporte', color: 'blue' },
  { id: 'std:viajes-alojamiento', label: 'Viajes y alojamiento', color: 'cyan' },
  { id: 'std:ocio', label: 'Ocio', color: 'purple' },
  { id: 'std:regalos', label: 'Regalos', color: 'pink' },
  { id: 'std:supermercado', label: 'Supermercado', color: 'green' },
  { id: 'std:restaurantes', label: 'Restaurantes', color: 'orange' },
  { id: 'std:hogar', label: 'Hogar', color: 'amber' },
  { id: 'std:deporte', label: 'Deporte', color: 'lime' },
  { id: 'std:salud', label: 'Salud', color: 'red' },
  { id: 'std:otros', label: 'Otros', color: 'stone' },
];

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

// The first palette color no predefined or custom category uses yet (teal, then indigo), else the
// palette cycles by how many custom categories exist.
export function defaultCustomColor(custom: readonly Category[]): PaletteId {
  const used = new Set(allCategories(custom).map((category) => category.color));
  return (
    PALETTE_IDS.find((id) => !used.has(id)) ??
    (PALETTE_IDS[custom.length % PALETTE_IDS.length] as PaletteId)
  );
}

export type LabelError = 'empty' | 'too-long' | 'taken' | 'limit';

// Why a custom label cannot be used, or null. A label with no letter or digit (only emoji or
// punctuation) counts as empty: it has nothing to compare by (labelKey, D-04). 'taken' is by labelKey
// against the predefined labels, the reserved 'Sin categoría' (D-16) and every custom label except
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
  const taken = [
    UNCATEGORIZED_LABEL,
    ...PREDEFINED_CATEGORIES.map((category) => category.label),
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
