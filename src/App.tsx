import { useMemo, useState } from 'react';
import { nowMs } from '../shared/clock.ts';
import { useSnapshot } from './data/useSnapshot.ts';
import { formatAge } from './domain/format.ts';
import { normalize } from './domain/normalize.ts';
import { CategoriesScreen } from './features/categories/CategoriesScreen.tsx';
import { Header } from './features/expenses/Header.tsx';
import { StaleBanner } from './features/expenses/StaleBanner.tsx';
import { PasteBox } from './features/setup/PasteBox.tsx';
import { Shell } from './features/shell/Shell.tsx';
import { CategoryWritesProvider } from './features/writes/CategoryWrites.tsx';
import { errorMessage, es } from './i18n/es.ts';
import { useAppStore } from './state/appStore.ts';

export function App() {
  const activeToken = useAppStore((state) => state.activeToken);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const token = pendingToken ?? activeToken;
  const query = useSnapshot(token);
  const setActiveToken = useAppStore((state) => state.setActiveToken);
  const setViewedToken = useAppStore((state) => state.setViewedToken);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const ledger = useMemo(() => (query.data ? normalize(query.data) : null), [query.data]);

  // Submitting the same token again after a failure must retry, since the query key is unchanged.
  const submit = (next: string) => {
    if (next === token) void query.refetch();
    else {
      setViewedToken(next);
      setPendingToken(next);
    }
  };

  const change = () => {
    // D-03: only the remembered token is cleared; every stored snapshot stays.
    setActiveToken(null);
    setViewedToken(null);
    setPendingToken(null);
  };

  if (!query.data || !ledger || token === null) {
    const remembered = token !== null && pendingToken === null;
    // D-07: a remembered tricount with nothing saved gets the message in place of the data.
    if (remembered && query.error) {
      return (
        <main className="mx-auto max-w-2xl space-y-3 p-4">
          <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-red-800">
            {es.noData(errorMessage(query.error.code))}
          </p>
          {/* D-08: only the user retries, never an automatic refetch. */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
              className="min-h-11 cursor-pointer rounded bg-accent px-3 text-on-accent motion-safe:transition-colors enabled:hover:bg-gray-700 enabled:active:bg-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span aria-hidden="true">{es.refreshGlyph}</span> {es.refresh}
            </button>
            <button
              type="button"
              onClick={change}
              className="-mx-2 min-h-11 cursor-pointer rounded px-2 text-blue-700 underline motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {es.change}
            </button>
          </div>
        </main>
      );
    }
    if (remembered && query.isFetching) {
      return (
        <main className="mx-auto max-w-2xl p-4">
          <p className="animate-pulse text-gray-600">{es.loadingExpenses}</p>
        </main>
      );
    }
    const error = query.error ? errorMessage(query.error.code) : null;
    return <PasteBox onSubmit={submit} busy={query.isFetching} error={error} />;
  }

  return (
    <main className="mx-auto max-w-2xl space-y-3 p-4">
      <Header
        title={query.data.registry.title}
        fetchedAt={query.data.fetchedAt}
        isFetching={query.isFetching}
        onRefresh={() => void query.refetch()}
        totalSpentMinor={ledger.totalSpentMinor}
        incomeExcludedCount={ledger.incomeExcludedCount}
        warnings={{
          unreadable:
            ledger.diagnostics.dropped +
            ledger.diagnostics.unknownKindCount +
            ledger.diagnostics.foreignCurrencyCount,
          unknownStatus: ledger.diagnostics.unknownStatusCount,
        }}
        onChange={change}
        actions={
          <button
            type="button"
            onClick={() => setCategoriesOpen(true)}
            className="min-h-11 cursor-pointer rounded border border-gray-300 px-3 text-sm font-semibold motion-safe:transition-colors hover:bg-gray-100 active:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {es.categoriesButton}
          </button>
        }
      />
      {query.isError && (
        <StaleBanner
          reason={errorMessage(query.error.code)}
          age={formatAge(query.data.fetchedAt, nowMs(), es.justNow)}
        />
      )}
      <CategoryWritesProvider key={token} token={token}>
        <Shell ledger={ledger} token={token} />
        {categoriesOpen && (
          <CategoriesScreen
            token={token}
            ledger={ledger}
            onClose={() => setCategoriesOpen(false)}
          />
        )}
      </CategoryWritesProvider>
    </main>
  );
}
