import { z } from 'zod';
import type { Snapshot } from './snapshot.ts';
import { TOKEN_PATTERN } from './token.ts';

// All of upstream API.md's "Standard categories" (D-22): the app's predefined categories are these
// codes themselves, so every one is writable. OTHER with empty custom text is the built-in category
// OTHER; OTHER with text is a custom category.
export const WRITABLE_CATEGORIES = [
  'GROCERIES',
  'FOOD_AND_DRINK',
  'TRANSPORT',
  'TRAVEL',
  'ENTERTAINMENT',
  'HEALTHCARE',
  'RENT_AND_UTILITIES',
  'SHOPPING',
  'INSURANCE',
  'OTHER',
  'UNCATEGORIZED',
] as const;

// Equals MAX_LABEL_LENGTH in src/domain/categories.ts. 02.1-SPIKE.md ("Custom text 40: accepted")
// measured Tricount storing 40 code points with accents and an emoji exactly as sent (RESEARCH A7).
export const MAX_CUSTOM_TEXT = 40;

export const MAX_WRITE_BODY_BYTES = 2048;

// Both come from 02.1-SPIKE.md. WRITE_GAP_MS is the paced-write gap (margin over the measured
// behaviour, not a measured limit; 30000 when the spike records none). WRITE_LOCKOUT_MS is the
// spike script's conservative default of 15 minutes: no 429 was ever reached, so it is not measured.
export const WRITE_GAP_MS = 1500;
export const WRITE_LOCKOUT_MS = 900_000;

const noControlChars = (text: string) => !/\p{Cc}/u.test(text);

export const categoryWriteSchema = z
  .strictObject({
    token: z.string().regex(TOKEN_PATTERN),
    // The entry uuid; membership of the allowlisted tricount is checked server-side.
    entryId: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[A-Za-z0-9-]+$/),
    category: z.enum(WRITABLE_CATEGORIES),
    categoryCustom: z
      .string()
      .refine(noControlChars)
      // The bound is checked on, and the schema outputs, the trimmed text, so what is forwarded to
      // Tricount is exactly what was validated (WR-01). The object refinements below see it too.
      .transform((text) => text.trim())
      .refine((text) => [...text].length <= MAX_CUSTOM_TEXT),
  })
  .refine((write) => write.category === 'OTHER' || write.categoryCustom === '', {
    message: 'custom text only with OTHER',
  });

export type CategoryWrite = z.infer<typeof categoryWriteSchema>;

// Returns a new snapshot with only that entry's category fields replaced, or the same object when no
// entry has that id. Never mutates its input.
export function patchSnapshotEntry(
  snapshot: Snapshot,
  entryId: string,
  write: { category: string; categoryCustom: string },
): Snapshot {
  if (!snapshot.entries.some((entry) => entry.id === entryId)) return snapshot;
  return {
    ...snapshot,
    entries: snapshot.entries.map((entry) =>
      entry.id === entryId
        ? { ...entry, category: write.category, categoryCustom: write.categoryCustom }
        : entry,
    ),
  };
}
