import { z } from 'zod';
import { knownCategoryIds } from './categories.ts';
import { type TagsData, tagsDataSchema } from './tags.ts';

// The exported tags file (STOR-02): a versioned envelope around ONE tricount's tags. The token,
// member names and amounts are not inputs to serializeTags, so they cannot reach the file (D-14).
// Rule keys (normalized expense names) and exception keys (entry ids) stay: they say what is tagged
// and are needed on the other device. `data` uses the same schema the store validates with, so
// stored and imported data obey one contract (STOR-01). Reading this file is a promise to future
// versions: a change needs version 2 plus a reader for 1, pinned by tests/fixtures/tags-file.v1.json.
export const TAGS_FILE_MAX_BYTES = 1_000_000;

export const tagsFileSchema = z.object({
  app: z.literal('expenses-bridge'),
  kind: z.literal('tags'),
  version: z.literal(1),
  exportedAt: z.string().max(40),
  data: tagsDataSchema,
});

// `data` is built field by field, so nothing else the store may hold (the quarantine, a future
// field) can leak into the file.
export function serializeTags(tags: TagsData, exportedAt: string): string {
  const { customCategories, nameRules, exceptions, excluded } = tags;
  return JSON.stringify(
    {
      app: 'expenses-bridge',
      kind: 'tags',
      version: 1,
      exportedAt,
      data: { customCategories, nameRules, exceptions, excluded },
    },
    null,
    2,
  );
}

export function exportFileName(today: string): string {
  return `expenses-bridge-tags-${today}.json`;
}

export type ParseFailure = 'unreadable' | 'shape' | 'too-large' | 'newer-version' | 'dangling';
export type ParseResult = { ok: true; data: TagsData } | { ok: false; reason: ParseFailure };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// A file is untrusted input (T-02-15): the size is checked on the UTF-8 bytes first, JSON.parse
// runs in a try/catch, and the v1 schema the store validates with decides the rest (it drops a
// '__proto__' key and caps ids, labels and colors). A rule that points to a category the file does
// not define is refused, because a reload would show it as an unknown id. Never throws, and
// nothing is written here: the caller confirms before it replaces any stored tags.
export function parseTagsFile(text: string): ParseResult {
  if (new TextEncoder().encode(text).length > TAGS_FILE_MAX_BYTES) {
    return { ok: false, reason: 'too-large' };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  if (
    isRecord(json) &&
    json.app === 'expenses-bridge' &&
    json.kind === 'tags' &&
    typeof json.version === 'number' &&
    json.version > 1
  ) {
    return { ok: false, reason: 'newer-version' };
  }
  const parsed = tagsFileSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'shape' };
  const { data } = parsed.data;
  const known = knownCategoryIds(data.customCategories);
  const dangling = [...Object.values(data.nameRules), ...Object.values(data.exceptions)].some(
    (id) => !known.has(id),
  );
  return dangling ? { ok: false, reason: 'dangling' } : { ok: true, data };
}

export function importCounts(data: TagsData): {
  rules: number;
  exceptions: number;
  categories: number;
} {
  return {
    rules: Object.keys(data.nameRules).length,
    exceptions: Object.keys(data.exceptions).length,
    categories: data.customCategories.length,
  };
}
