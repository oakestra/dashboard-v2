import { useCallback, useContext, useMemo, useSyncExternalStore } from 'react';

import { AddonContext } from './context';
import { useHostContext } from './hooks';

/**
 * Where preferences are kept. The shell's store is the browser's localStorage; the test host keeps
 * them in memory. Values are strings, `usePreference` does the JSON.
 */
export interface PreferenceStore {
  get: (key: string) => string | null;
  /** `null` removes the entry. */
  set: (key: string, value: string | null) => void;
  /** Calls back when `key` changes, in this tab or another one. Returns the unsubscribe. */
  subscribe: (key: string, onChange: () => void) => () => void;
}

/** A store that forgets everything on reload: for tests and for hosts without storage. */
export function createMemoryPreferenceStore(initial?: Record<string, string>): PreferenceStore {
  const values = new Map(Object.entries(initial ?? {}));
  const listeners = new Map<string, Set<() => void>>();
  return {
    get: (key) => values.get(key) ?? null,
    set: (key, value) => {
      if (value === null) values.delete(key);
      else values.set(key, value);
      listeners.get(key)?.forEach((listener) => listener());
    },
    subscribe: (key, onChange) => {
      const set = listeners.get(key) ?? new Set();
      listeners.set(key, set);
      set.add(onChange);
      return () => set.delete(onChange);
    },
  };
}

/** `<user>:<addon>:<name>`. Scoped so two users on one browser, or two addons, never collide. */
export function preferenceKey(username: string | undefined, scope: string, name: string): string {
  return [username ?? '', scope, name].map(encodeURIComponent).join(':');
}

type SetPreference<T> = (value: T | ((current: T) => T)) => void;

/**
 * A personal preference of the signed-in user: a view mode, a collapsed panel, the last used
 * filter. It applies at once, survives reloads and stays in this browser.
 *
 * Not for settings other people or the backend depend on: those are saved to the addon's backend
 * through a form. And not for secrets, this is plain browser storage.
 *
 * `value` must survive `JSON.stringify`. A stored value that no longer parses, or that `isValid`
 * rejects (an option an update removed), reads as `fallback`.
 */
export function usePreference<T>(
  name: string,
  fallback: T,
  options?: { isValid?: (value: unknown) => value is T },
): [value: T, setValue: SetPreference<T>, reset: () => void] {
  const host = useHostContext();
  // Inside an addon the name is the addon's own; shell pages share the `shell` scope.
  const scope = useContext(AddonContext)?.addonId ?? 'shell';
  const key = preferenceKey(host.user?.username, scope, name);
  const store = host.preferences;
  const isValid = options?.isValid;

  const raw = useSyncExternalStore(
    useCallback((onChange) => store.subscribe(key, onChange), [store, key]),
    () => store.get(key),
    () => null,
  );
  // Parsed once per stored string, so objects keep their identity between renders.
  const value = useMemo<T>(() => {
    if (raw === null) return fallback;
    try {
      const parsed: unknown = JSON.parse(raw);
      return isValid && !isValid(parsed) ? fallback : (parsed as T);
    } catch {
      return fallback;
    }
    // `fallback` is usually a literal; a new object on every render must not defeat the memo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, isValid]);

  const setValue = useCallback<SetPreference<T>>(
    (next) => {
      const resolved =
        typeof next === 'function'
          ? (next as (current: T) => T)(readStored(store, key, fallback, isValid))
          : next;
      store.set(key, JSON.stringify(resolved));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, key, isValid],
  );
  const reset = useCallback(() => store.set(key, null), [store, key]);
  return [value, setValue, reset];
}

function readStored<T>(
  store: PreferenceStore,
  key: string,
  fallback: T,
  isValid?: (value: unknown) => value is T,
): T {
  const raw = store.get(key);
  if (raw === null) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isValid && !isValid(parsed) ? fallback : (parsed as T);
  } catch {
    return fallback;
  }
}
