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

// A spread with a computed key creates an own property even for 'constructor' or '__proto__',
// and never assigns into the input map.
export function assignName(tags: TagsData, nameKey: string, categoryId: string): TagsData {
  return { ...tags, nameRules: { ...tags.nameRules, [nameKey]: categoryId } };
}
