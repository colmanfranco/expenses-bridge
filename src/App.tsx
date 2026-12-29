import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { Snapshot } from '../shared/snapshot.ts';
import { type ApiError, fetchSnapshot } from './data/fetchSnapshot.ts';
import { PasteBox } from './features/setup/PasteBox.tsx';
import { errorMessage, es } from './i18n/es.ts';

export function App() {
  const [token, setToken] = useState<string | null>(null);
  const query = useQuery<Snapshot, ApiError>({
    queryKey: ['snapshot', token],
    queryFn: () => fetchSnapshot(token as string),
    enabled: token !== null,
  });

  // Submitting the same token again after a failure must retry, since the query key is unchanged.
  const submit = (next: string) => {
    if (next === token) void query.refetch();
    else setToken(next);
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
