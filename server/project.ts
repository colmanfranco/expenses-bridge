import { type Snapshot, snapshotSchema } from '../shared/snapshot.ts';

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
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

function payerOf(entry: Obj): string {
  const direct = str(entry.membership_uuid_owner);
  if (direct !== '') return direct;
  const owned = entry.membership_owned;
  if (isObj(owned)) {
    for (const value of Object.values(owned)) {
      if (isObj(value)) return str(value.uuid);
      break;
    }
  }
  return '';
}

// Tolerant extraction: the raw payload is unofficial and untrusted, so only the projected output is
// validated. Copies nothing beyond the Snapshot fields: category and category_custom travel as plain
// strings (D-01), while the alias pointer, attachments, allocations, amount_local and numeric ids do not.
export function projectRegistry(registry: unknown, fetchedAt: string): Snapshot {
  const reg: Obj = isObj(registry) ? registry : {};

  const members = wrapped(reg.memberships).map(({ value }) => {
    const uuid = str(value.uuid);
    const alias = isObj(value.alias) ? value.alias : {};
    return { uuid, name: str(alias.display_name) || uuid, status: str(value.status, 'UNKNOWN') };
  });

  const entries: Snapshot['entries'] = [];
  let total = 0;
  let dropped = 0;
  // Every wrapper item counts toward the total, so an unrecognized key or a malformed item is reported
  // as dropped (D-02/DATA-09) instead of vanishing from the reconciliation.
  const wrappers = Array.isArray(reg.all_registry_entry) ? reg.all_registry_entry : [];
  for (const wrapper of wrappers) {
    if (!isObj(wrapper)) {
      total += 1;
      dropped += 1;
      continue;
    }
    for (const [key, value] of Object.entries(wrapper)) {
      total += 1;
      if (key !== 'RegistryEntry' || !isObj(value)) {
        dropped += 1;
        continue;
      }
      const amount = isObj(value.amount) ? value.amount : {};
      const id = str(value.uuid);
      const date = str(value.date);
      const amountValue = str(amount.value);
      if (id === '' || date === '' || amountValue === '') {
        dropped += 1;
        continue;
      }
      entries.push({
        id,
        date,
        description: str(value.description),
        typeTransaction: str(value.type_transaction, 'UNKNOWN'),
        status: str(value.status, 'UNKNOWN'),
        amount: { value: amountValue, currency: str(amount.currency) },
        payerUuid: payerOf(value),
        category: str(value.category),
        categoryCustom: str(value.category_custom),
      });
    }
  }

  return snapshotSchema.parse({
    schema: 1,
    fetchedAt,
    registry: { title: str(reg.title), currency: str(reg.currency) },
    members,
    entries,
    diagnostics: { dropped, totalUpstreamEntries: total },
  });
}

export type EntryIndex = {
  registryId: number;
  entries: ReadonlyMap<string, { id: number; type: string; status: string }>;
};

// Maps each entry uuid to its integer id, type and status, from the same raw registry the snapshot
// is projected from. The index stays in server memory: numeric ids never enter a Snapshot or a
// response. A numeric string id is not accepted, so a malformed id can never reach an upstream URL.
export function indexRegistry(registry: unknown): EntryIndex | null {
  if (!isObj(registry) || !Number.isSafeInteger(registry.id)) return null;
  const entries = new Map<string, { id: number; type: string; status: string }>();
  for (const { key, value } of wrapped(registry.all_registry_entry)) {
    if (key !== 'RegistryEntry') continue;
    const uuid = str(value.uuid);
    if (uuid === '' || !Number.isSafeInteger(value.id)) continue;
    entries.set(uuid, {
      id: value.id as number,
      type: str(value.type_transaction),
      status: str(value.status),
    });
  }
  return { registryId: registry.id as number, entries };
}
