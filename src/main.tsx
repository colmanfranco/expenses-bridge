import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './index.css';

// D-08: a 429 is never auto-retried, so no query retries or refetches on its own.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false },
  },
});

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// Temporal is native in current browsers; older ones (for example iPhones before Safari 27.3) get
// the polyfill, fetched as its own chunk only when needed so it never weighs on the main bundle.
if (typeof globalThis.Temporal === 'undefined') {
  await import('temporal-polyfill/global');
}

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
