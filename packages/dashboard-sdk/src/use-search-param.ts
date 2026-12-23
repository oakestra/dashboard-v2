import { useCallback } from 'react';

import { setOrDelete, useUrlParams } from './url-params';

/**
 * One URL search param as state. Setting it to `fallback` removes it, so default views keep a
 * clean URL. Updates replace the history entry: typing into a filter should not fill the back
 * button with one entry per keystroke. The setter keeps its identity across URL changes, so it can
 * go to memoized children. Setters of several params can be called in the same event.
 */
export function useSearchParam(
  key: string,
  fallback = '',
): [value: string, setValue: (value: string) => void] {
  const { params, update } = useUrlParams();
  const setValue = useCallback(
    (value: string) => update((next) => setOrDelete(next, key, value, fallback)),
    [update, key, fallback],
  );
  return [params.get(key) ?? fallback, setValue];
}
