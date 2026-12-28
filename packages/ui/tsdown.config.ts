import { defineConfig } from 'tsdown';

// Builds the published package only. Inside the monorepo everything imports `src/` directly
// (package.json `exports`); `publishConfig` swaps in `dist/` when the package is packed.
export default defineConfig({
  // The subpaths stay separate entries: each is its own lazily loaded shared module.
  entry: [
    'src/index.ts',
    'src/chart.ts',
    'src/chart-primitives.ts',
    'src/data-table.ts',
    'src/command.ts',
    'src/combobox.ts',
    'src/chat.ts',
    'src/map.ts',
    'src/location-map.ts',
    'src/flow.ts',
    'src/form.ts',
  ],
  format: 'esm',
  platform: 'neutral',
  // One output file per source file, so subpaths share component modules instead of each
  // carrying a copy, and `styles.css` can scan `dist/components` for class names.
  unbundle: true,
  // Declarations come from tsc with this package's tsconfig.json, which sets stableTypeOrdering.
  dts: true,
  fixedExtension: false,
  deps: {
    onlyBundle: [],
    // location-map-impl imports the map subpath by its package name, so the host's shared module
    // (and its one MapLibre copy) serves it. Resolved through the package's own exports, tsdown
    // would turn it into a relative `./map.js` and a tarball-built host would load a second map.
    // The form subpath does the same with the root: its contexts (section registry, leave guard)
    // must be the host's shared copy. It takes the combobox by name too, like the field of an
    // addon would.
    neverBundle: ['@oakestra/ui/map', '@oakestra/ui/combobox', '@oakestra/ui'],
  },
  // Kept at `dist/styles/` so the relative `@source '../components'` in styles.css points at the
  // built components, just as it points at the sources in the monorepo.
  copy: [{ from: 'src/styles/*.css', to: 'dist/styles' }],
  checks: {
    // shadcn's 'use client' markers. Unbundled output keeps them at the top of each file anyway,
    // and nothing here is a React Server Components build.
    moduleLevelDirective: false,
  },
  failOnWarn: true,
  // One line per emitted file would bury the rest of the root `pnpm build` output.
  report: false,
});
