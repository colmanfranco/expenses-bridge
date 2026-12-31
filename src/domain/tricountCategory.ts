import type { WRITABLE_CATEGORIES } from '../../shared/categoryWrite.ts';
import { UNCATEGORIZED_ID } from './categories.ts';
import { TRICOUNT_MAP } from './categorize.ts';

// The write mapping, the exact inverse of the read mapping (D-09, D-10). Derived from TRICOUNT_MAP
// and never retyped, so the two cannot drift: a category id that has a Tricount type is written as
// that type with no custom text. Everything else (predefined categories without a type, and every
// custom category) is written as OTHER with the label as custom text, the only shape the Tricount
// app displays as text (02.1-SPIKE.md "App display"). Sin categoría is UNCATEGORIZED.
const ENUM_BY_ID: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(Object.entries(TRICOUNT_MAP).map(([tricountType, id]) => [id, tricountType])),
);

export type TricountCategory = {
  category: (typeof WRITABLE_CATEGORIES)[number];
  categoryCustom: string;
};

export function toTricount(categoryId: string, label: string): TricountCategory {
  if (categoryId === UNCATEGORIZED_ID) return { category: 'UNCATEGORIZED', categoryCustom: '' };
  if (Object.hasOwn(ENUM_BY_ID, categoryId)) {
    // Every value of ENUM_BY_ID is a key of TRICOUNT_MAP, and each is in WRITABLE_CATEGORIES.
    return { category: ENUM_BY_ID[categoryId] as TricountCategory['category'], categoryCustom: '' };
  }
  return { category: 'OTHER', categoryCustom: label.trim() };
}
