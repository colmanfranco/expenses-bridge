import { z } from 'zod';
import {
  type Category,
  MAX_CUSTOM_CATEGORIES,
  MAX_LABEL_LENGTH,
  PALETTE_IDS,
  type PaletteId,
} from './categories.ts';

// What the user authored (STOR-01): nameRules maps a name key to a category id, exceptions maps an
// entry id to a category id. `excluded` holds entry ids reserved for Phase 3 and has no UI here.
// Derived values (the Tricount match, a row's resolved category) are never stored.
export type TagsData = {
  customCategories: Category[];
  nameRules: Record<string, string>;
  exceptions: Record<string, string>;
  excluded: string[];
};

// One module-level frozen value: a selector that built a fresh empty object per call would loop
// Zustand 5.
export const EMPTY_TAGS: TagsData = Object.freeze({
  customCategories: Object.freeze([]) as unknown as Category[],
  nameRules: Object.freeze({}) as Record<string, string>,
  exceptions: Object.freeze({}) as Record<string, string>,
  excluded: Object.freeze([]) as unknown as string[],
});

// Copy of a record without the own key `key`; the input is never touched.
function withoutKey(map: Record<string, string>, key: string): Record<string, string> {
  const { [key]: _removed, ...rest } = map;
  return rest;
}

// Zod 4 records drop a '__proto__' key on parse, so a writer that stored one would lose it silently
// on the next load or import. The writers refuse it instead (what is written always loads back);
// `nameKey` never produces it, so only a row id or a direct caller can reach the refusal.
const isStorableKey = (key: string): boolean => key !== '__proto__';

// A spread with a computed key creates an own property even for 'constructor', and never assigns
// into the input map. With `fromRowId` ("Todos" chosen on a row) the rule is
// written and only that row's own exception is removed, so that row follows the new rule while
// other rows keep their exceptions (D-06).
export function assignName(
  tags: TagsData,
  nameKey: string,
  categoryId: string,
  fromRowId?: string,
): TagsData {
  if (!isStorableKey(nameKey)) return tags;
  const nameRules = { ...tags.nameRules, [nameKey]: categoryId };
  if (fromRowId === undefined) return { ...tags, nameRules };
  return { ...tags, nameRules, exceptions: withoutKey(tags.exceptions, fromRowId) };
}

// "Solo este" always writes an exception, also when the id equals what the name level gives today:
// the user pinned this entry, so a later rule change must not move it (D-06).
export function setException(tags: TagsData, rowId: string, categoryId: string): TagsData {
  if (!isStorableKey(rowId)) return tags;
  return { ...tags, exceptions: { ...tags.exceptions, [rowId]: categoryId } };
}

// A new custom category goes after the existing ones, so chips keep creation order (CAT-07). The
// input is never touched.
export function createCategory(tags: TagsData, category: Category): TagsData {
  return { ...tags, customCategories: [...tags.customCategories, category] };
}

// Delete a custom category (CAT-08, D-16): every rule and exception that points to it moves to
// `targetId` (the explicit 'none' for Sin categoría, so the names do not fall back to keyword
// suggestions) and the category is removed, all in one returned value. A std: id, 'none' or an id
// already gone is not in customCategories, so the tags come back unchanged (a double tap is a
// no-op). Exceptions stay exceptions even when they now equal their name's rule (D-06). New maps
// are built from own entries; the input is never touched.
export function deleteCategory(tags: TagsData, id: string, targetId: string): TagsData {
  if (!tags.customCategories.some((category) => category.id === id)) return tags;
  const moved = (map: Record<string, string>): Record<string, string> =>
    Object.fromEntries(
      Object.entries(map).map(([key, value]) => [key, value === id ? targetId : value]),
    );
  return {
    ...tags,
    customCategories: tags.customCategories.filter((category) => category.id !== id),
    nameRules: moved(tags.nameRules),
    exceptions: moved(tags.exceptions),
  };
}

// Rename or recolor one custom category (CAT-07). Rules and exceptions store ids, so every pill
// follows at once. A std: or unknown id is not in the list and the tags come back unchanged.
export function updateCategory(
  tags: TagsData,
  id: string,
  patch: { label: string; color: PaletteId },
): TagsData {
  if (!tags.customCategories.some((category) => category.id === id)) return tags;
  return {
    ...tags,
    customCategories: tags.customCategories.map((category) =>
      category.id === id ? { ...category, label: patch.label, color: patch.color } : category,
    ),
  };
}

// Bulk confirm (D-12, CAT-06): every choice becomes a name rule in one spread-built map (fromEntries
// and spread both define own properties), so a name such as 'constructor' stays an own key and the input is never touched. Exceptions, categories and
// `excluded` are kept; the same choices twice give deep-equal tags.
export function confirmSuggestions(
  tags: TagsData,
  choices: readonly { nameKey: string; categoryId: string }[],
): TagsData {
  const written = Object.fromEntries(
    choices
      .filter(({ nameKey }) => isStorableKey(nameKey))
      .map(({ nameKey, categoryId }) => [nameKey, categoryId]),
  );
  return { ...tags, nameRules: { ...tags.nameRules, ...written } };
}

// Persisted shape of one tricount's entry (STOR-01). Max lengths and array caps bound what a
// hand-edited or corrupted blob can make the app hold, except for the record KEYS: a name key comes
// from a Tricount description and an exception key from an entry id, both unbounded text the writer
// stores as it is. A key cap would let one long description fail the whole entry on the next load
// (backed up and dropped), so keys are uncapped and the blob stays bounded by the storage quota.
// Values are category ids the app itself writes (at most 40 characters), so their cap is safe. The label is counted in code points with the
// array spread, the same count the category form uses, so an emoji label accepted by the form is
// never backed up and dropped on reload. No transforms: the parsed value is the stored value, and
// Zod 4 records drop a '__proto__' key and keep 'constructor' as an own key.
// `excluded` defaults to [] so a Phase 3 that starts writing it needs no migration.
export const tagsDataSchema = z.object({
  customCategories: z
    .array(
      z.object({
        id: z.string().regex(/^cus:[0-9a-f-]{36}$/),
        label: z
          .string()
          .refine((label) => [...label].length >= 1 && [...label].length <= MAX_LABEL_LENGTH),
        color: z.enum(PALETTE_IDS),
      }),
    )
    .max(MAX_CUSTOM_CATEGORIES),
  nameRules: z.record(z.string(), z.string().max(100)),
  exceptions: z.record(z.string(), z.string().max(100)),
  excluded: z.array(z.string().max(100)).max(5000).default([]),
});
