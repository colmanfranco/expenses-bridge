import type { Snapshot } from '../../shared/snapshot.ts';
import { parseDecimalToMinor } from './money.ts';
import { nameKey } from './names.ts';

// Counting policy (D-18), confirmed by the user against the Tricount app: only ACTIVE expenses
// count; INACTIVE entries are deleted ones and are left out of the list; SETTLED entries are shown
// but do not count. A status never seen so far counts (when the row is an expense) and is reported
// in the header, so a new upstream status can neither silently shrink nor inflate the total.
// The header count is the number of rows shown in the list. Changing the policy is editing this block.
export const HIDDEN_STATUSES: readonly string[] = ['INACTIVE'];
export const NOT_COUNTED_STATUSES: readonly string[] = ['SETTLED'];
export const KNOWN_STATUSES: readonly string[] = ['ACTIVE', 'INACTIVE', 'SETTLED'];
export const ENTRY_COUNT_MODE: 'rows' | 'expenses' = 'rows';
// Key of the matching candidate in .private/candidates.json (reconcile.real.test.ts).
export const POLICY_KEY: 'ACTIVE' | 'ACTIVE+SETTLED' | 'CUSTOM' = 'ACTIVE';

export type Kind = 'expense' | 'income' | 'transfer' | 'unknown';

export type LedgerRow = {
  id: string;
  // Chronological sort key: the upstream wall-clock time as ISO text, 'YYYY-MM-DDTHH:MM:SS.ffffff'.
  sortKey: string;
  // 'YYYY-MM-DD' and 'YYYY-MM' of the upstream wall-clock time.
  date: string;
  month: string;
  name: string;
  // Key of the name rules (D-09), derived from `name`.
  nameKey: string;
  // Money out is positive: the negated upstream amount, in minor units.
  amountMinor: number;
  kind: Kind;
  status: string;
  payerName: string;
  counts: boolean;
  excludedReason: 'income' | 'transfer' | 'status' | 'currency' | 'unknown' | null;
  // Tricount's own category as sent upstream (D-01); the resolver maps it (D-04).
  tricount: { standard: string; custom: string };
};

export type Ledger = {
  title: string;
  currency: string;
  memberNames: string[];
  rows: LedgerRow[];
  totalSpentMinor: number;
  entryCount: number;
  incomeExcludedCount: number;
  diagnostics: {
    dropped: number;
    hiddenCount: number;
    unknownKindCount: number;
    unknownStatusCount: number;
    foreignCurrencyCount: number;
    statusCounts: Record<string, number>;
    kindCounts: Record<string, number>;
  };
};

const KIND_BY_TYPE: Record<string, Kind> = {
  NORMAL: 'expense',
  INCOME: 'income',
  BALANCE: 'transfer',
};

function bump(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1;
}

// Upstream dates are wall-clock text without a zone ('2026-11-30 23:59:59.000000'). The Tricount
// app shows that calendar day (confirmed at the D-18 checkpoint), so the text is read as a plain
// date-time, which no time zone can move. Null when it is not a date-time at all.
function parseUpstreamDate(text: string): { sortKey: string; date: string; month: string } | null {
  try {
    const dateTime = Temporal.PlainDateTime.from(text.trim());
    const day = dateTime.toPlainDate();
    return {
      sortKey: dateTime.toString({ fractionalSecondDigits: 6 }),
      date: day.toString(),
      month: day.toPlainYearMonth().toString(),
    };
  } catch {
    return null;
  }
}

function excludedReasonFor(
  kind: Kind,
  status: string,
  currency: string,
  registryCurrency: string,
): LedgerRow['excludedReason'] {
  if (kind === 'income') return 'income';
  if (kind === 'transfer') return 'transfer';
  if (kind === 'unknown') return 'unknown';
  if (NOT_COUNTED_STATUSES.includes(status)) return 'status';
  if (currency !== registryCurrency) return 'currency';
  return null;
}

export function normalize(snapshot: Snapshot): Ledger {
  const memberNamesByUuid = new Map(snapshot.members.map((member) => [member.uuid, member.name]));
  const registryCurrency = snapshot.registry.currency;

  const statusCounts: Record<string, number> = {};
  const kindCounts: Record<string, number> = {};
  const rows: LedgerRow[] = [];
  let dropped = snapshot.diagnostics.dropped;
  let hiddenCount = 0;
  let unknownKindCount = 0;
  let unknownStatusCount = 0;
  let foreignCurrencyCount = 0;
  let totalSpentMinor = 0;
  let incomeExcludedCount = 0;

  for (const entry of snapshot.entries) {
    const kind = KIND_BY_TYPE[entry.typeTransaction] ?? 'unknown';
    bump(statusCounts, entry.status);
    bump(kindCounts, kind);

    if (HIDDEN_STATUSES.includes(entry.status)) {
      hiddenCount += 1;
      continue;
    }

    const when = parseUpstreamDate(entry.date);
    let parsedAmount: number | null = null;
    try {
      parsedAmount = parseDecimalToMinor(entry.amount.value);
    } catch {
      parsedAmount = null;
    }
    if (when === null || parsedAmount === null) {
      dropped += 1;
      continue;
    }

    const reason = excludedReasonFor(kind, entry.status, entry.amount.currency, registryCurrency);
    const counts = reason === null;
    const amountMinor = -parsedAmount;
    const name = entry.description.trim() || '(sin concepto)';

    if (kind === 'unknown') unknownKindCount += 1;
    if (kind === 'expense' && entry.amount.currency !== registryCurrency) foreignCurrencyCount += 1;
    // The warning says the movement counts in the total, so only a counted row may raise it.
    if (counts && !KNOWN_STATUSES.includes(entry.status)) unknownStatusCount += 1;
    if (kind === 'income') incomeExcludedCount += 1;
    if (counts) totalSpentMinor += amountMinor;

    rows.push({
      id: entry.id,
      ...when,
      name,
      nameKey: nameKey(name),
      amountMinor,
      kind,
      status: entry.status,
      payerName: memberNamesByUuid.get(entry.payerUuid) ?? '—',
      counts,
      excludedReason: reason,
      tricount: { standard: entry.category, custom: entry.categoryCustom },
    });
  }

  const countingRows = rows.filter((row) => row.counts).length;
  return {
    title: snapshot.registry.title,
    currency: registryCurrency,
    memberNames: snapshot.members.map((member) => member.name),
    rows,
    totalSpentMinor,
    entryCount: ENTRY_COUNT_MODE === 'rows' ? rows.length : countingRows,
    incomeExcludedCount,
    diagnostics: {
      dropped,
      hiddenCount,
      unknownKindCount,
      unknownStatusCount,
      foreignCurrencyCount,
      statusCounts,
      kindCounts,
    },
  };
}
