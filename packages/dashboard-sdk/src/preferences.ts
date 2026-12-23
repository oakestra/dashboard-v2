import {
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';

import { AddonContext } from './context';
import { useHostContext } from './hooks';

/**
 * Host only: where preferences are kept. Addons use `usePreference()`. The shell's store is the
 * browser's localStorage; the test host keeps them in memory. Values are strings, `usePreference`
 * does the JSON.
 */
export interface PreferenceStore {
  get: (key: string) => string | null;
  /** `null` removes the entry. */
  set: (key: string, value: string | null) => void;
  /** Calls back when `key` changes, in this tab or another one. Returns the unsubscribe. */
  subscribe: (key: string, onChange: () => void) => () => void;
}

/**
 * A store that forgets everything on reload: for hosts without storage, and for tests, which import
 * it from `@oakestra/dashboard-sdk/testing`.
 */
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

/**
 * Host only, and for tests from `@oakestra/dashboard-sdk/testing`: `<user>:<addon>:<name>`. Scoped
 * so two users on one browser, or two addons, never collide.
 */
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
  // Usually an inline function, which must not give the setter a new identity on every render.
  const latestIsValid = useRef(isValid);
  useLayoutEffect(() => {
    latestIsValid.current = isValid;
  });

  const raw = useSyncExternalStore(
    useCallback((onChange) => store.subscribe(key, onChange), [store, key]),
    () => store.get(key),
    () => null,
  );
  // Parsed once per stored string, so objects keep their identity between renders.
  const parsed = useMemo(() => parseStored(raw), [raw]);
  const stored = onlyValid(parsed, isValid);
  // The fallback is usually a literal: a new object with the same content is the same fallback, or
  // the value would change with every render.
  const fallbackJson = JSON.stringify(fallback);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableFallback = useMemo(() => fallback, [fallbackJson]);

  const setValue = useCallback<SetPreference<T>>(
    (next) => {
      const current = onlyValid(parseStored(store.get(key)), latestIsValid.current);
      const resolved =
        typeof next === 'function'
          ? (next as (current: T) => T)(current ? current.value : stableFallback)
          : next;
      store.set(key, JSON.stringify(resolved));
    },
    [store, key, stableFallback],
  );
  const reset = useCallback(() => store.set(key, null), [store, key]);
  return [stored ? stored.value : stableFallback, setValue, reset];
}

/** `null` when nothing usable is stored. Wrapped, because `null` is a value one can store. */
function parseStored(raw: string | null): { value: unknown } | null {
  if (raw === null) return null;
  try {
    return { value: JSON.parse(raw) as unknown };
  } catch {
    return null;
  }
}

function onlyValid<T>(
  stored: { value: unknown } | null,
  isValid?: (value: unknown) => value is T,
): { value: T } | null {
  if (stored === null) return null;
  try {
    return isValid && !isValid(stored.value) ? null : (stored as { value: T });
  } catch {
    // A check that reads a property of a stored `null`, for example.
    return null;
  }
}
