import { useState } from 'react';
import { useSnapshot } from './data/useSnapshot.ts';
import { PasteBox } from './features/setup/PasteBox.tsx';
import { errorMessage, es } from './i18n/es.ts';
import { useAppStore } from './state/appStore.ts';

export function App() {
  const activeToken = useAppStore((state) => state.activeToken);
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const token = pendingToken ?? activeToken;
  const query = useSnapshot(token);

  // Submitting the same token again after a failure must retry, since the query key is unchanged.
  const submit = (next: string) => {
    if (next === token) void query.refetch();
    else setPendingToken(next);
  };

  if (!query.data) {
    const error = query.error ? errorMessage(query.error.code) : null;
    return <PasteBox onSubmit={submit} busy={query.isFetching} error={error} />;
  }

  return (
    <main className="mx-auto max-w-2xl p-4">
      <h1 className="text-2xl font-bold">{query.data.registry.title}</h1>
      <p>{es.entries(query.data.entries.length)}</p>
    </main>
  );
}
