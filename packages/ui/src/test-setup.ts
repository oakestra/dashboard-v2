import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// The first render of a file takes longer than the default second on a busy machine.
configure({ asyncUtilTimeout: 10_000 });

afterEach(cleanup);

// Radix Select and friends call these in jsdom, which lacks them.
Object.assign(window.HTMLElement.prototype, {
  scrollIntoView: () => {},
  hasPointerCapture: () => false,
  releasePointerCapture: () => {},
});

// Radix Switch, Checkbox and Slider measure themselves.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
