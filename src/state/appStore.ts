import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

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
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ activeToken: state.activeToken }),
    },
  ),
);
