import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    restoreMocks: true,
    // Vitest answers every CSS import with an empty string, `?raw` included, unless the file is
    // listed here. addon-theme.test.ts compares the theme files as text.
    css: { include: [/\/(?:addon-)?theme\.css/] },
  },
});
