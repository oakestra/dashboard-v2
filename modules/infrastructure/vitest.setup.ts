import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest globals are off, so Testing Library does not unmount between tests on its own.
afterEach(cleanup);

// The first render of a file takes longer than the default second on a busy machine.
configure({ asyncUtilTimeout: 10_000 });

// jsdom lacks what Radix components measure and scroll with.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Object.assign(Element.prototype, { scrollIntoView: () => {} });

// React Flow reads transforms through DOMMatrixReadOnly; nodes still render without layout metrics.
globalThis.DOMMatrixReadOnly ??= class {
  m22 = 1;
  constructor(transform?: string) {
    const scale = /scale\(([\d.]+)\)/.exec(transform ?? '')?.[1];
    this.m22 = scale ? Number(scale) : 1;
  }
} as unknown as typeof DOMMatrixReadOnly;
