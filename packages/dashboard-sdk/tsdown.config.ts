import { defineConfig } from 'tsdown';

// Builds the published package only. Inside the monorepo everything imports `src/` directly
// (package.json `exports`); `publishConfig` swaps in `dist/` when the package is packed.
export default defineConfig({
  entry: [
    'src/index.ts',
    'src/federation.ts',
    'src/host.ts',
    'src/style-check.ts',
    'src/testing.tsx',
    'src/testing-setup.ts',
    'src/vite.ts',
  ],
  format: 'esm',
  // `federation` and `vite` run in Node (addons' vite.config.ts), `style-check` in ESLint, the
  // rest in the browser and in test runners.
  platform: 'neutral',
  // One output file per source file. `testing` and the root entry must import the very same
  // `context.js`, otherwise the test providers and the hooks hold different React contexts.
  unbundle: true,
  // Declarations come from tsc with this package's tsconfig.json, which sets stableTypeOrdering.
  dts: true,
  fixedExtension: false,
  // @oakestra/ui: see test-page-chrome.tsx for why it is not a peer dependency.
  deps: { neverBundle: [/^node:/, '@oakestra/ui'], onlyBundle: [] },
  failOnWarn: true,
  // One line per emitted file would bury the rest of the root `pnpm build` output.
  report: false,
});
