/**
 * Vitest setup for addon tests: list it in `test.setupFiles` as
 * `@oakestra/dashboard-sdk/testing/setup`. It registers the jest-dom matchers, unmounts after
 * every test and fills the gaps of jsdom that the dashboard's components fall into, so addons do
 * not each collect their own list of polyfills.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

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
