import { useLayoutEffect, useRef } from 'react';

/**
 * `value` while `open`, and the last such value once closed. Callers of a dialog usually derive
 * its text from the thing it is about and clear that thing to close it, so without this the text
 * falls back ("Delete application?") while the dialog is still fading out.
 */
export function useLastWhileOpen<T>(open: boolean, value: T): T {
  const last = useRef(value);
  useLayoutEffect(() => {
    if (open) last.current = value;
  });
  // State cannot hold this: storing a value that is new on every render would render forever. The
  // ref is only read while closed, when nothing writes it.
  // eslint-disable-next-line react-hooks/refs
  return open ? value : last.current;
}
