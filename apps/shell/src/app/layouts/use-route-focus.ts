import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

import { pageContent } from './ShellPageChrome';

/** Longer than the exit animation of a sheet, whose focused element only disappears after it. */
const CLOSING_MS = 400;

/**
 * Moves focus into the page after a navigation, but only when the element that had it is gone (a
 * list item of the previous page, a link of the mobile menu). Someone going through the sidebar
 * or a row of tabs with the keyboard keeps their place.
 */
export function useRouteFocus(): void {
  const { pathname } = useLocation();
  const previous = useRef(pathname);

  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const origin = document.activeElement;
    // Removing the focused element leaves the focus on the body.
    if (!origin || origin === document.body) {
      pageContent()?.focus({ preventScroll: true });
      return;
    }
    const timer = setTimeout(() => {
      if (origin.isConnected) return;
      const content = pageContent();
      const active = document.activeElement;
      if (content?.contains(active) || active?.closest('[role=dialog], [role=alertdialog]')) return;
      content?.focus({ preventScroll: true });
    }, CLOSING_MS);
    return () => clearTimeout(timer);
  }, [pathname]);
}
