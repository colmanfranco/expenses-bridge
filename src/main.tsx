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

// D-23: the browser must provide native Temporal (Chrome 144+, Firefox 139+, Safari/iOS 27.3+); there
// is no polyfill. Every static import above is evaluated before this check, so none of them may touch
// Temporal at module top level or the screen below could never show; src/main.dom.test.tsx imports
// this module with no Temporal global to enforce that.
const temporalReady = typeof globalThis.Temporal !== 'undefined';

// Without Temporal the paste box cannot render, so this screen has no button: updating the browser
// is the only fix.
createRoot(root).render(
  <StrictMode>
    {temporalReady ? (
      <QueryClientProvider client={queryClient}>
        <AppErrorBoundary onReset={() => queryClient.clear()}>
          <App />
        </AppErrorBoundary>
      </QueryClientProvider>
    ) : (
      <ErrorScreen message={es.unsupportedBrowser} />
    )}
  </StrictMode>,
);
