import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    restoreMocks: true,
    // User-event tests need more than the default 5 s on a busy machine.
    testTimeout: 30_000,
    // Vitest answers every CSS import with an empty string, `?raw` included, unless the file is
    // listed here. addon-theme.test.ts compares the theme files as text.
    css: { include: [/\/(?:addon-)?theme\.css/] },
  },
});
