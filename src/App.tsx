import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchSnapshot } from './data/fetchSnapshot.ts';
import { PasteBox } from './features/setup/PasteBox.tsx';
import { es } from './i18n/es.ts';

export function App() {
  const [token, setToken] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ['snapshot', token],
    queryFn: () => fetchSnapshot(token as string),
    enabled: token !== null,
  });

  if (!query.data) return <PasteBox onSubmit={setToken} busy={query.isFetching} />;

  return (
    <main className="mx-auto max-w-2xl p-4">
      <h1 className="text-2xl font-bold">{query.data.registry.title}</h1>
      <p>{es.entries(query.data.entries.length)}</p>
    </main>
  );
}
