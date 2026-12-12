import { createMemoryPreferenceStore, type PreferenceStore } from '@oakestra/dashboard-sdk';

/** Versioned, so a later change of the stored shape can leave the old entries behind. */
export const PREFERENCE_PREFIX = 'oakestra.pref.v1:';

/**
 * Preferences in localStorage. Changes made in another tab arrive through the `storage` event,
 * which a tab does not get for its own writes, so those notify the listeners directly.
 *
 * Storage can be unavailable (blocked by the browser, full): preferences then live in memory for
 * the tab, which is better than a page that throws on a view toggle.
 */
export function createBrowserPreferenceStore(storage: Storage | undefined): PreferenceStore {
  if (!storage) return createMemoryPreferenceStore();
  const memory = createMemoryPreferenceStore();
  const failed = new Set<string>();
  const listeners = new Map<string, Set<() => void>>();
  const emit = (key: string) => listeners.get(key)?.forEach((listener) => listener());

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
      if (event.storageArea !== storage) return;
      // `key` is null when the whole storage was cleared.
      if (event.key === null) for (const key of listeners.keys()) emit(key);
      else if (event.key.startsWith(PREFERENCE_PREFIX)) {
        emit(event.key.slice(PREFERENCE_PREFIX.length));
      }
    });
  }

  return {
    get: (key) => {
      if (failed.has(key)) return memory.get(key);
      try {
        return storage.getItem(PREFERENCE_PREFIX + key);
      } catch {
        return memory.get(key);
      }
    },
    set: (key, value) => {
      try {
        if (value === null) storage.removeItem(PREFERENCE_PREFIX + key);
        else storage.setItem(PREFERENCE_PREFIX + key, value);
        failed.delete(key);
      } catch {
        failed.add(key);
        memory.set(key, value);
      }
      emit(key);
    },
    subscribe: (key, onChange) => {
      const set = listeners.get(key) ?? new Set();
      listeners.set(key, set);
      set.add(onChange);
      return () => set.delete(onChange);
    },
  };
}

function browserStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export const preferenceStore = createBrowserPreferenceStore(browserStorage());
