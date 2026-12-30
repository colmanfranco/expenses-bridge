import type { StoragePort } from './snapshotCache.ts';

// Blocked storage (the global's getter throws a SecurityError) or full storage (setItem throws) must
// degrade to "nothing stored", never break a render or a load Tricount answered (WR-02). The snapshot
// cache is disposable (D-05), so losing a write is acceptable. The global is resolved inside each
// call, never at module load.
export const browserStorage: StoragePort = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Nothing to do: a write that cannot be saved is simply not remembered.
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Same as setItem: removal is best effort.
    }
  },
};
