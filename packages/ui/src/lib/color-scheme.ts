import * as React from 'react';

type ColorScheme = 'light' | 'dark';

function subscribe(onChange: () => void) {
  if (typeof MutationObserver === 'undefined') return () => undefined;
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

const getSnapshot = (): ColorScheme =>
  document.documentElement.classList.contains('dark') ? 'dark' : 'light';

// Matches the theme tokens, which follow the `.dark` class only and never the OS preference.
const getServerSnapshot = (): ColorScheme => 'light';

/** The active theme, read from the `.dark` class on `<html>` and updated when it toggles. */
function useColorScheme(): ColorScheme {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export { useColorScheme };
export type { ColorScheme };
