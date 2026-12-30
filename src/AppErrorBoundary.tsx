import { Component, type ReactNode } from 'react';
import { ErrorScreen } from './features/setup/ErrorScreen.tsx';
import { es } from './i18n/es.ts';
import { useAppStore } from './state/appStore.ts';

// D-03: only the remembered token is cleared; every stored snapshot stays.
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  // Remounting App empties its paste state, and with no remembered token it shows the paste box (D-01).
  backToStart = () => {
    useAppStore.getState().setActiveToken(null);
    this.setState({ failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <ErrorScreen message={es.crashed} actionLabel={es.backToStart} onAction={this.backToStart} />
    );
  }
}
