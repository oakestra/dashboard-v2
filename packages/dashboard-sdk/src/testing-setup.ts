/**
 * Vitest setup for addon tests: list it in `test.setupFiles` as
 * `@oakestra/dashboard-sdk/testing/setup`. It registers the jest-dom matchers, unmounts after
 * every test, gives async queries more time and polyfills what the dashboard's components need and
 * jsdom lacks.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Pages are lazy, so the first `findBy` of a file also waits for their modules. On a busy CI machine
// that takes longer than the default second and fails tests that are fine. Call `configure` in a
// setup file or test of your own to change it.
configure({ asyncUtilTimeout: 10_000 });

// Without `globals: true` Testing Library cannot register its own cleanup.
afterEach(cleanup);

if (typeof window !== 'undefined') {
  // The sidebar's mobile check and anything responsive in script.
  const win = window as { matchMedia?: (query: string) => MediaQueryList };
  win.matchMedia ??= (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });

  // Radix Switch, Checkbox, Slider and Popover measure themselves.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  // The section outline of forms and anything that loads on scroll.
  globalThis.IntersectionObserver ??= class {
    readonly root = null;
    readonly rootMargin = '';
    readonly scrollMargin = '';
    readonly thresholds = [];
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  } as unknown as typeof IntersectionObserver;

  // Radix Select scrolls its options into view and captures the pointer.
  const element = Element.prototype as unknown as Record<string, unknown>;
  element.scrollIntoView ??= () => {};
  element.hasPointerCapture ??= () => false;
  element.releasePointerCapture ??= () => {};

  // jsdom logs "Not implemented" on every call; null is what a browser without WebGL returns, so
  // maps render their fallback.
  HTMLCanvasElement.prototype.getContext = () => null;
}
