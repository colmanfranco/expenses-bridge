import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { readAllowedTokens, readCredentials } from '../server/config.ts';
import { projectRegistry } from '../server/project.ts';
import { login, mergeEnvelope, registryUrl, upstreamHeaders } from '../server/upstream.ts';
import { nowMs, toIsoInstant } from '../shared/clock.ts';
import { TOKEN_PATTERN } from '../shared/token.ts';

// User-run spike capture (RESEARCH.md spike checklist 1-9, D-17): reads the DEV installation's
// credentials file, fetches the registry once, and writes redacted files under git-ignored
// .private/. Console output is aggregates only: counts, enum values, byte sizes. Never
// descriptions, member names, uuids, the share token or credentials.

type Obj = Record<string, unknown>;

type CandidateTotals = { spendingMinor: number; expenseCount: number };

export type CaptureSummary = {
  envelopeKeys: string[];
  responseItemKeys: string[];
  paginationKeys: string[];
  registryKeys: string[];
  entryCount: number;
  roundNumberFlag: boolean;
  typeTransactionCounts: Record<string, number>;
  statusCounts: Record<string, number>;
  typeStatusPairs: Record<string, number>;
  signCountsByType: Record<string, { negative: number; positive: number; zero: number }>;
  currencyCounts: Record<string, number>;
  registryCurrency: string;
  amountLocalCount: number;
  dateFormatAllMatch: boolean;
  minDate: string | null;
  maxDate: string | null;
  nearMidnight: { date: string; amountValue: string }[];
  ownerShapeCounts: { flat: number; nested: number; missing: number };
  uuidPresentCount: number;
  membersWithRealDisplayName: number;
  categoryCounts: Record<string, number>;
  categoryCustomCount: number;
  rawBytes: number;
  projectedBytes: number;
  capBytes: number;
  candidates: Record<'ACTIVE' | 'ACTIVE+SETTLED' | 'NOT_INACTIVE', CandidateTotals>;
  rowCounts: {
    all: number;
    byType: Record<string, number>;
    byStatus: Record<string, number>;
  };
  tokenLength: number;
  tokenMatchesPattern: boolean;
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/;
const MONEY_PATTERN = /^-?\d+(\.\d{1,2})?$/;
const ROUND_NUMBERS = new Set([50, 100, 200, 250, 500, 1000]);
const CAP_BYTES = 4_500_000;

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function bump(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1;
}

function sortedKeys(value: unknown): string[] {
  return isObj(value) ? Object.keys(value).sort() : [];
}

// Each memberships / all_registry_entry item is a wrapper object: iterate its keys, take the value.
function wrapped(list: unknown): { key: string; value: Obj }[] {
  const out: { key: string; value: Obj }[] = [];
  if (!Array.isArray(list)) return out;
  for (const wrapper of list) {
    if (!isObj(wrapper)) continue;
    for (const [key, value] of Object.entries(wrapper)) {
      if (isObj(value)) out.push({ key, value });
    }
  }
  return out;
}

// Local string-split parser, independent of the browser money code: "-395.00" gives -39500 cents.
function toCents(text: string): number {
  const negative = text.startsWith('-');
  const [whole = '0', fraction = ''] = (negative ? text.slice(1) : text).split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return negative ? -cents : cents;
}

function secondsOfDay(date: string): number {
  const [hours = 0, minutes = 0, seconds = 0] = (date.split(' ')[1] ?? '')
    .split(':')
    .map((part) => Number.parseFloat(part));
  return hours * 3600 + minutes * 60 + seconds;
}

export function summarizeRegistry(envelope: unknown, shareToken: string): CaptureSummary {
  const merged = mergeEnvelope(envelope);
  const registry = isObj(merged.Registry) ? merged.Registry : {};
  const registryCurrency = str(registry.currency);

  const responseItems =
    isObj(envelope) && Array.isArray(envelope.Response) ? envelope.Response : [];
  const paginationKeys = new Set<string>();
  if (isObj(envelope)) for (const key of sortedKeys(envelope.Pagination)) paginationKeys.add(key);
  for (const item of responseItems) {
    if (isObj(item)) for (const key of sortedKeys(item.Pagination)) paginationKeys.add(key);
  }

  const entries = wrapped(registry.all_registry_entry)
    .filter(({ key }) => key === 'RegistryEntry')
    .map(({ value }) => value);

  const typeTransactionCounts: Record<string, number> = {};
  const statusCounts: Record<string, number> = {};
  const typeStatusPairs: Record<string, number> = {};
  const signCountsByType: CaptureSummary['signCountsByType'] = {};
  const currencyCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  const ownerShapeCounts = { flat: 0, nested: 0, missing: 0 };
  let amountLocalCount = 0;
  let uuidPresentCount = 0;
  let categoryCustomCount = 0;
  let dateFormatAllMatch = true;
  let minDate: string | null = null;
  let maxDate: string | null = null;
  const timed: { date: string; amountValue: string; distance: number }[] = [];

  const candidateStatusSets = {
    ACTIVE: (status: string) => status === 'ACTIVE',
    'ACTIVE+SETTLED': (status: string) => status === 'ACTIVE' || status === 'SETTLED',
    NOT_INACTIVE: (status: string) => status !== 'INACTIVE',
  } as const;
  const candidates: CaptureSummary['candidates'] = {
    ACTIVE: { spendingMinor: 0, expenseCount: 0 },
    'ACTIVE+SETTLED': { spendingMinor: 0, expenseCount: 0 },
    NOT_INACTIVE: { spendingMinor: 0, expenseCount: 0 },
  };

  for (const entry of entries) {
    const type = str(entry.type_transaction) || 'UNKNOWN';
    const status = str(entry.status) || 'UNKNOWN';
    const amount = isObj(entry.amount) ? entry.amount : {};
    const amountValue = str(amount.value).trim();
    const currency = str(amount.currency);
    const date = str(entry.date);

    bump(typeTransactionCounts, type);
    bump(statusCounts, status);
    bump(typeStatusPairs, `${type}/${status}`);
    bump(currencyCounts, currency || '(none)');

    const signs = signCountsByType[type] ?? { negative: 0, positive: 0, zero: 0 };
    signCountsByType[type] = signs;
    if (MONEY_PATTERN.test(amountValue)) {
      const cents = toCents(amountValue);
      if (cents < 0) signs.negative += 1;
      else if (cents > 0) signs.positive += 1;
      else signs.zero += 1;
    }

    if (entry.amount_local !== undefined && entry.amount_local !== null) amountLocalCount += 1;
    if (str(entry.uuid) !== '') uuidPresentCount += 1;

    if (str(entry.membership_uuid_owner) !== '') ownerShapeCounts.flat += 1;
    else if (isObj(entry.membership_owned)) ownerShapeCounts.nested += 1;
    else ownerShapeCounts.missing += 1;

    if (typeof entry.category === 'string') bump(categoryCounts, entry.category || '(empty)');
    else if (entry.category !== undefined && entry.category !== null) {
      bump(categoryCounts, `(${typeof entry.category})`);
    }
    if (str(entry.category_custom) !== '') categoryCustomCount += 1;

    if (DATE_PATTERN.test(date)) {
      const day = date.slice(0, 10);
      if (minDate === null || day < minDate) minDate = day;
      if (maxDate === null || day > maxDate) maxDate = day;
      const seconds = secondsOfDay(date);
      timed.push({ date, amountValue, distance: Math.min(seconds, 86_400 - seconds) });
    } else {
      dateFormatAllMatch = false;
    }

    // The same counting rules the plan 01-07 normalizer applies, so the reconciliation compares
    // like with like: NORMAL, registry currency, uuid + date + amount.value present, money parses.
    const counts =
      type === 'NORMAL' &&
      currency === registryCurrency &&
      str(entry.uuid) !== '' &&
      date !== '' &&
      amountValue !== '' &&
      MONEY_PATTERN.test(amountValue);
    if (counts) {
      for (const name of Object.keys(candidateStatusSets) as (keyof typeof candidateStatusSets)[]) {
        if (candidateStatusSets[name](status)) {
          candidates[name].spendingMinor += -toCents(amountValue);
          candidates[name].expenseCount += 1;
        }
      }
    }
  }

  const members = wrapped(registry.memberships);
  const membersWithRealDisplayName = members.filter(({ value }) => {
    const alias = isObj(value.alias) ? value.alias : {};
    const displayName = str(alias.display_name);
    return displayName !== '' && displayName !== str(value.uuid);
  }).length;

  const nearMidnight = timed
    .filter(({ distance }) => distance <= 3600)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 4)
    .map(({ date, amountValue }) => ({ date, amountValue }));

  const projected = projectRegistry(registry, '1970-01-01T00:00:00.000Z');

  return {
    envelopeKeys: sortedKeys(envelope),
    responseItemKeys: sortedKeys(merged),
    paginationKeys: [...paginationKeys].sort(),
    registryKeys: sortedKeys(registry),
    entryCount: entries.length,
    roundNumberFlag: ROUND_NUMBERS.has(entries.length),
    typeTransactionCounts,
    statusCounts,
    typeStatusPairs,
    signCountsByType,
    currencyCounts,
    registryCurrency,
    amountLocalCount,
    dateFormatAllMatch,
    minDate,
    maxDate,
    nearMidnight,
    ownerShapeCounts,
    uuidPresentCount,
    membersWithRealDisplayName,
    categoryCounts,
    categoryCustomCount,
    rawBytes: Buffer.byteLength(JSON.stringify(envelope)),
    projectedBytes: Buffer.byteLength(JSON.stringify(projected)),
    capBytes: CAP_BYTES,
    candidates,
    rowCounts: {
      all: entries.length,
      byType: typeTransactionCounts,
      byStatus: statusCounts,
    },
    tokenLength: shareToken.length,
    tokenMatchesPattern: TOKEN_PATTERN.test(shareToken),
  };
}

const REDACTED_KEYS = new Set(['pointer', 'attachment', 'attachments', 'gallery']);

// Deep copy without alias pointers (emails, phones) and attachments, at any depth.
export function redactEnvelope(envelope: unknown): unknown {
  if (Array.isArray(envelope)) return envelope.map(redactEnvelope);
  if (isObj(envelope)) {
    const out: Obj = {};
    for (const [key, value] of Object.entries(envelope)) {
      if (!REDACTED_KEYS.has(key)) out[key] = redactEnvelope(value);
    }
    return out;
  }
  return envelope;
}

function writePrivate(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  chmodSync(path, 0o600);
}

export async function capture(opts: {
  credsPath: string;
  outDir: string;
  fetch: typeof fetch;
  log: (line: string) => void;
  now: () => number;
}): Promise<CaptureSummary> {
  const { credsPath, outDir, log } = opts;

  // parseEnv returns a plain object: process.env is never touched.
  const parsed = parseEnv(readFileSync(credsPath, 'utf8'));
  const shareToken = [...readAllowedTokens(parsed)][0];
  if (shareToken === undefined) {
    throw new Error(`No share token: add TRICOUNT_ALLOWED_TOKENS=<token> to ${credsPath}`);
  }
  const creds = readCredentials(parsed);
  if (creds === null) {
    throw new Error(`Missing TRICOUNT_APP_ID or TRICOUNT_DEVICE_TOKEN in ${credsPath}`);
  }

  const session = await login(creds, opts.fetch);
  const response = await opts.fetch(registryUrl(session.userId, shareToken), {
    method: 'GET',
    headers: upstreamHeaders(creds, session.token),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Registry request failed: HTTP ${response.status}`);
  const envelope: unknown = await response.json();

  const registryValue = mergeEnvelope(envelope).Registry;
  if (registryValue === undefined) {
    throw new Error('The response holds no Registry: the share token is probably unknown');
  }

  const summary = summarizeRegistry(envelope, shareToken);
  mkdirSync(outDir, { recursive: true, mode: 0o700 });
  const files = {
    raw: join(outDir, 'registry.raw.json'),
    snapshot: join(outDir, 'snapshot.json'),
    candidates: join(outDir, 'candidates.json'),
    summary: join(outDir, 'capture-summary.json'),
  };
  writePrivate(files.raw, redactEnvelope(envelope));
  writePrivate(files.snapshot, projectRegistry(registryValue, toIsoInstant(opts.now())));
  writePrivate(files.candidates, { candidates: summary.candidates, rowCounts: summary.rowCounts });
  writePrivate(files.summary, summary);

  log(JSON.stringify(summary, null, 2));
  for (const path of Object.values(files)) log(`wrote ${path}`);
  return summary;
}

function flag(argv: string[], name: string, fallback: string): string {
  const index = argv.indexOf(name);
  return (index >= 0 ? argv[index + 1] : undefined) ?? fallback;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  capture({
    // D-17: the dev installation only, never the production credentials file.
    credsPath: resolve(flag(argv, '--creds', '.private/tricount-creds.dev.env')),
    outDir: resolve(flag(argv, '--out', '.private')),
    fetch: globalThis.fetch,
    log: (line) => console.log(line),
    now: nowMs,
  }).then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : 'capture failed');
      process.exit(1);
    },
  );
}
