import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

// A slow backend can keep a page short for a while. After this, a jump would only disturb the user.
const RESTORE_TIMEOUT_MS = 5000;

const USER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Scrolls to `target` as soon as the page is long enough, unless the user does something first.
 * Returns the function that gives up; `onEnd` runs however it ends.
 */
function restoreScroll(element: HTMLElement, target: number, onEnd: () => void): () => void {
  const observer = new ResizeObserver(apply);
  const timer = setTimeout(stop, RESTORE_TIMEOUT_MS);

  function stop() {
    clearTimeout(timer);
    observer.disconnect();
    for (const type of USER_INPUT) window.removeEventListener(type, stop);
    onEnd();
  }
  function apply() {
    element.scrollTop = target;
    // Browsers round the offset, so it can end up a fraction short.
    if (element.scrollTop >= target - 1) stop();
  }

  for (const type of USER_INPUT) window.addEventListener(type, stop, { passive: true });
  // The panel has a fixed height; what grows while a page loads is its content.
  for (const child of element.children) observer.observe(child);
  apply();
  return stop;
}

/**
 * Page scroll for the panel the pages scroll in. The browser and react-router only manage the
 * window, so without this a new page opens at the previous page's offset and Back loses its place.
 *
 * Keyed on the path: search params hold page state (filters, the applications view), and changing
 * those must not move the page.
 */
export function usePageScroll(): RefObject<HTMLElement | null> {
  const panel = useRef<HTMLElement>(null);
  const { key, pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const positions = useRef(new Map<string, number>());

  const restoring = useRef<{ target: number; stop: () => void } | null>(null);

  // A layout effect, so the listener of the previous page is gone before its content shrinks.
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const remember = () => {
      // A page that is still short clamps the offset, which must not replace the one to restore.
      if (!restoring.current) positions.current.set(key, element.scrollTop);
    };
    element.addEventListener('scroll', remember, { passive: true });
    return () => element.removeEventListener('scroll', remember);
  }, [key]);

  const previousPath = useRef(pathname);
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    if (previousPath.current === pathname) {
      // A search param write creates a new history entry without a scroll event to record it.
      positions.current.set(key, restoring.current?.target ?? element.scrollTop);
      return;
    }
    previousPath.current = pathname;
    restoring.current?.stop();
    if (hash) return;

    if (navigationType !== NavigationType.Pop) {
      element.scrollTop = 0;
      // Below the md breakpoint the panel does not scroll, the window does.
      document.documentElement.scrollTop = 0;
      return;
    }

    const target = positions.current.get(key) ?? 0;
    let ended = false;
    const stop = restoreScroll(element, target, () => {
      ended = true;
      restoring.current = null;
    });
    if (!ended) restoring.current = { target, stop };
  }, [pathname, hash, key, navigationType]);

  useEffect(() => () => restoring.current?.stop(), []);

  return panel;
}
