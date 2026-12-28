import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    // The first role query of a file needs more than the default 5 s on a busy machine.
    testTimeout: 30_000,
  },
});
