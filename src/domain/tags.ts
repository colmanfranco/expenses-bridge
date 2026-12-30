import type { Category } from './categories.ts';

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

// A spread with a computed key creates an own property even for 'constructor' or '__proto__',
// and never assigns into the input map. With `fromRowId` ("Todos" chosen on a row) the rule is
// written and only that row's own exception is removed, so that row follows the new rule while
// other rows keep their exceptions (D-06).
export function assignName(
  tags: TagsData,
  nameKey: string,
  categoryId: string,
  fromRowId?: string,
): TagsData {
  const nameRules = { ...tags.nameRules, [nameKey]: categoryId };
  if (fromRowId === undefined) return { ...tags, nameRules };
  return { ...tags, nameRules, exceptions: withoutKey(tags.exceptions, fromRowId) };
}

// "Solo este" always writes an exception, also when the id equals what the name level gives today:
// the user pinned this entry, so a later rule change must not move it (D-06).
export function setException(tags: TagsData, rowId: string, categoryId: string): TagsData {
  return { ...tags, exceptions: { ...tags.exceptions, [rowId]: categoryId } };
}
