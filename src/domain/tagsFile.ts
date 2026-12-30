import { z } from 'zod';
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
