import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { createProxy } from '../../server/handler.ts';
import { nowMs } from '../../shared/clock.ts';
import type { Snapshot } from '../../shared/snapshot.ts';
import { App } from '../App.tsx';
import { useAppStore } from '../state/appStore.ts';

// Test-only. Imported by *.dom.test.tsx files, never by the app, so it stays out of the bundle
// (T-02.1-18). It runs the real proxy over an in-memory Tricount, so a DOM test exercises the whole
// write path (browser client, gates, entry index, PUT, write-through) without the live API.

export const TOKEN = 'tSYNTH12345';

const ENV = {
  TRICOUNT_ALLOWED_TOKENS: TOKEN,
  TRICOUNT_APP_ID: 'APPID-FAKE-111',
  TRICOUNT_DEVICE_TOKEN: 'DEVICE-FAKE-222',
};

type RawEntry = {
  uuid: string;
  id: number;
  category: string;
  category_custom: string;
  [key: string]: unknown;
};

export type RawRegistry = {
  id: number;
  all_registry_entry: { RegistryEntry: RawEntry }[];
  [key: string]: unknown;
};

// First integer id handed to an entry: numeric ids exist only upstream, so tests can tell a leak.
const FIRST_ENTRY_ID = 1001;

// The raw upstream registry a snapshot would have been projected from, accepted by the real
// projectRegistry and indexRegistry. Entry uuids are the snapshot ids; integer ids are made up.
export function rawRegistryFrom(snapshot: Snapshot): RawRegistry {
  return {
    id: 1,
    uuid: 'registry-synthetic',
    title: snapshot.registry.title,
    currency: snapshot.registry.currency,
    public_identifier_token: TOKEN,
    memberships: snapshot.members.map((member, index) => ({
      RegistryMembership: {
        id: index + 1,
        uuid: member.uuid,
        status: member.status,
        alias: { display_name: member.name },
      },
    })),
    all_registry_entry: snapshot.entries.map((entry, index) => ({
      RegistryEntry: {
        uuid: entry.id,
        id: FIRST_ENTRY_ID + index,
        type_transaction: entry.typeTransaction,
        status: entry.status,
        date: entry.date,
        description: entry.description,
        amount: entry.amount,
        membership_uuid_owner: entry.payerUuid,
        category: entry.category,
        category_custom: entry.categoryCustom,
      },
    })),
  };
}

export type RecordedPut = { entryId: string; category: string; categoryCustom: string };
export type UpstreamCall = { method: string; path: string };

export type TricountApi = {
  // Every PUT the in-memory Tricount applied, in order, keyed by the entry uuid.
  puts: RecordedPut[];
  // Every request the proxy sent upstream, applied or refused.
  upstreamCalls(): UpstreamCall[];
  // A number makes every following upstream PUT answer that status; 'network' makes the browser's
  // POST reject with a TypeError (as an offline browser does) before any request is made.
  failPuts(status: number | 'network'): void;
  succeedPuts(): void;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

export function installTricountApi({ snapshot }: { snapshot: Snapshot }): TricountApi {
  const registry = rawRegistryFrom(snapshot);
  const puts: RecordedPut[] = [];
  const calls: UpstreamCall[] = [];
  let failure: number | 'network' | null = null;

  const entryByIntegerId = (id: number) =>
    registry.all_registry_entry.map((item) => item.RegistryEntry).find((entry) => entry.id === id);

  // Upstream is always a stub: jsdom's AbortSignal is not Node's, so a real fetch would reject it.
  const upstream = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    calls.push({ method, path: url.pathname });

    if (method === 'POST' && url.pathname.endsWith('/session-registry-installation')) {
      return json({
        Response: [
          { Token: { token: 'SESSION-FAKE-333' } },
          { UserPerson: { id: 42, session_timeout: 604800 } },
        ],
      });
    }
    if (method === 'GET' && url.pathname.endsWith('/registry')) {
      return json({ Response: [{ Registry: structuredClone(registry) }] });
    }
    const target = /\/registry-entry\/(\d+)$/.exec(url.pathname);
    if (method === 'PUT' && target !== null) {
      if (typeof failure === 'number')
        return json({ Error: [{ error_description: 'no' }] }, failure);
      const entry = entryByIntegerId(Number(target[1]));
      if (entry === undefined) return json({ Error: [{ error_description: 'unknown' }] }, 400);
      const body = JSON.parse(String(init?.body)) as { category: string; category_custom: string };
      entry.category = body.category;
      entry.category_custom = body.category_custom;
      puts.push({
        entryId: entry.uuid,
        category: body.category,
        categoryCustom: body.category_custom,
      });
      return json({ Response: [{ Id: { id: entry.id } }] });
    }
    return json({}, 500);
  }) as typeof fetch;

  const proxy = createProxy({ env: ENV, fetch: upstream });
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (method === 'POST' && failure === 'network') throw new TypeError('Failed to fetch');
    // The init's signal is left out: jsdom's AbortSignal is not Node's, and Request would refuse it.
    return proxy.handle(
      new Request(new URL(String(input), 'http://localhost'), {
        method,
        headers: init?.headers,
        body: init?.body,
      }),
    );
  });

  return {
    puts,
    upstreamCalls: () => [...calls],
    failPuts(status) {
      failure = status;
    },
    succeedPuts() {
      failure = null;
    },
  };
}

// Seeds what a previous successful load leaves behind (as App.dom.test.tsx's seedRemembered does),
// then renders the real App. Call installTricountApi first so a refresh or a write reaches it.
export function renderApp(snapshot: Snapshot) {
  localStorage.setItem('eb:app', JSON.stringify({ state: { activeToken: TOKEN }, version: 1 }));
  localStorage.setItem(
    `eb:snap:${TOKEN}`,
    JSON.stringify({ v: 1, data: { savedAtMs: nowMs(), snapshot } }),
  );
  void useAppStore.persist.rehydrate();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
}
