import { useEffect, useState } from 'react';

/**
 * `value` once it has not changed for `ms`, for a request that depends on what is being typed. The
 * first value is there at once. Pass a string or number, or memoise an object: one that is new on
 * every render never settles.
 */
export function useDebouncedValue<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(() => value);
  useEffect(() => {
    // The updater form, because `value` itself may be a function.
    const timer = setTimeout(() => setDebounced(() => value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}
