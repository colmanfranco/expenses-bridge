import { Component, type ReactNode } from 'react';
import { ErrorScreen } from './features/setup/ErrorScreen.tsx';
import { es } from './i18n/es.ts';
import { useAppStore } from './state/appStore.ts';
import { browserStorage } from './storage/browserStorage.ts';
import { snapshotKey } from './storage/snapshotCache.ts';

// D-24: crash recovery clears the remembered token, deletes that token's stored snapshot and (through
// onReset) the in-memory query cache, so pasting the same link again loads fresh data instead of
// re-rendering the data that crashed. Other tricounts' snapshots stay. "Cambiar" is a different path
// and still keeps every snapshot (D-03).
export class AppErrorBoundary extends Component<
  { children: ReactNode; onReset?: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  // Remounting App empties its paste state, and with no remembered token it shows the paste box (D-01).
  backToStart = () => {
    // A pasted link is not remembered until its fetch succeeds, so the crashing tricount may be only the
    // viewed one; drop the snapshot of each.
    const { activeToken, viewedToken, setActiveToken, setViewedToken } = useAppStore.getState();
    for (const token of new Set([activeToken, viewedToken])) {
      if (token) browserStorage.removeItem(snapshotKey(token));
    }
    setActiveToken(null);
    setViewedToken(null);
    this.props.onReset?.();
    this.setState({ failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <ErrorScreen message={es.crashed} actionLabel={es.backToStart} onAction={this.backToStart} />
    );
  }
}
