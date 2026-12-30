import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isValidToken } from '../../shared/token.ts';
import { browserStorage } from '../storage/browserStorage.ts';

type AppState = {
  activeToken: string | null;
  setActiveToken: (token: string | null) => void;
};

// Only the remembered share token lives here. The snapshot has its own disposable key (eb:snap:<token>)
// and no Tricount credential ever reaches the browser.
export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      activeToken: null,
      setActiveToken: (token) => set({ activeToken: token }),
    }),
    {
      name: 'eb:app',
      version: 1,
      storage: createJSONStorage(() => browserStorage),
      partialize: (state) => ({ activeToken: state.activeToken }),
      // A corrupted or hand-edited remembered token would otherwise fail as INVALID_TOKEN on every visit.
      // zustand calls merge on the first visit too, with persistedState undefined.
      merge: (persistedState, currentState) => {
        const stored =
          typeof persistedState === 'object' && persistedState !== null
            ? (persistedState as { activeToken?: unknown }).activeToken
            : null;
        const activeToken = typeof stored === 'string' && isValidToken(stored) ? stored : null;
        return { ...currentState, activeToken };
      },
    },
  ),
);
