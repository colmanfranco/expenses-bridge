import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { AppErrorBoundary } from './AppErrorBoundary.tsx';
import { ErrorScreen } from './features/setup/ErrorScreen.tsx';
import { es } from './i18n/es.ts';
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
// Every static import above is evaluated before this await, so none of them may touch Temporal at
// module top level; src/main.dom.test.tsx imports this module with no Temporal global to enforce that.
let temporalReady = true;
if (typeof globalThis.Temporal === 'undefined') {
  try {
    await import('temporal-polyfill/global');
  } catch {
    temporalReady = false;
  }
}

// D-22: with no Temporal the paste box cannot render, so this screen offers Recargar only, and only
// the user's press reloads (D-08).
createRoot(root).render(
  <StrictMode>
    {temporalReady ? (
      <QueryClientProvider client={queryClient}>
        <AppErrorBoundary>
          <App />
        </AppErrorBoundary>
      </QueryClientProvider>
    ) : (
      <ErrorScreen
        message={es.startupFailed}
        actionLabel={es.reload}
        onAction={() => window.location.reload()}
      />
    )}
  </StrictMode>,
);
