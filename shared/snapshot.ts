import { z } from 'zod';

// Snapshot v1: the slim projection the proxy returns and the browser accepts.
// Enum-like fields stay plain strings so unknown upstream values survive.
export const snapshotSchema = z.object({
  schema: z.literal(1),
  fetchedAt: z.string(),
  registry: z.object({ title: z.string(), currency: z.string() }),
  members: z.array(z.object({ uuid: z.string(), name: z.string(), status: z.string() })),
  entries: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      description: z.string(),
      typeTransaction: z.string(),
      status: z.string(),
      amount: z.object({ value: z.string(), currency: z.string() }),
      payerUuid: z.string(),
      // Tricount's own category (D-01). Absent in snapshots cached by Phase 1, hence the default.
      category: z.string().default(''),
      categoryCustom: z.string().default(''),
    }),
  ),
  diagnostics: z.object({ dropped: z.number(), totalUpstreamEntries: z.number() }),
});

export type Snapshot = z.infer<typeof snapshotSchema>;

export const ERROR_CODES = [
  'METHOD_NOT_ALLOWED',
  'INVALID_TOKEN',
  'TOKEN_NOT_ALLOWED',
  'PROXY_NOT_CONFIGURED',
  'TRICOUNT_NOT_FOUND',
  'UPSTREAM_CLIENT_OUTDATED',
  'UPSTREAM_RATE_LIMITED',
  'UPSTREAM_AUTH',
  'UPSTREAM_UNAVAILABLE',
  'WRITE_REFUSED',
  'INVALID_REQUEST',
  'UNSUPPORTED_MEDIA_TYPE',
  'CROSS_SITE_REQUEST',
  'ENTRY_NOT_FOUND',
  'ENTRY_NOT_WRITABLE',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const errorBodySchema = z.object({ error: z.object({ code: z.string() }) });
