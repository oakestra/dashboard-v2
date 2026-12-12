/**
 * Import rules of addon code, shared by the published `./addon` preset and the monorepo config
 * (which applies them to `addons/*` and, with a few additions, to `modules/*`), so the two
 * cannot drift apart.
 */

export const SDK_TESTING_ENTRY = '@oakestra/dashboard-sdk/testing';

/** The shell's own pieces (the query cache policy), for the shell and the SDK's test host only. */
export const SDK_HOST_ENTRY = '@oakestra/dashboard-sdk/host';

export const publicEntryPattern = {
  group: ['@oakestra/*/src', '@oakestra/*/src/**'],
  message: 'Import packages by their public entry points.',
};

/**
 * The SDK's Vite plugin runs in Node and pulls in Vite and Module Federation, so it belongs in the
 * build config only. Its own pattern, so the config files can drop it and keep the rest.
 */
export const sdkVitePattern = {
  group: ['@oakestra/dashboard-sdk/vite', '@oakestra/dashboard-sdk/vite/*'],
  message: 'The SDK Vite plugin is for vite.config.ts and vitest.config.ts only.',
};

/**
 * `@oakestra/api` is a shared singleton (`sharedDeps` in the SDK's federation.ts), so its
 * schemas and status helpers cost an addon nothing at runtime. The API client still comes from
 * the host, which owns the token and the refresh, so the factories stay banned.
 */
export const apiFactoryPaths = [
  {
    name: '@oakestra/api',
    importNames: [
      'createOakestraApi',
      'createOakestraClient',
      'createAddonsClient',
      'createAddonsManagerApi',
      'createMarketplaceApi',
      'createJsonClient',
    ],
    allowTypeImports: true,
    message:
      'Get the API client from useOakestraApi() (system-manager) or useAddonClient() (your own backend); never build one.',
  },
];

/**
 * gitignore semantics: `@oakestra/*` bans every package, the `!` entries let the public ones
 * through, and the entries after them ban subpaths again that a negated package would let pass.
 */
const allowedPackages = [
  '@oakestra/*',
  '!@oakestra/dashboard-sdk',
  SDK_TESTING_ENTRY,
  SDK_HOST_ENTRY,
  // Module Federation is configured by oakestraAddon(); a hand-written setup drifts from the host.
  '@oakestra/dashboard-sdk/federation',
  // Node only, for ESLint itself.
  '@oakestra/dashboard-sdk/style-check',
  '!@oakestra/ui',
  '!@oakestra/ui/chart',
  '!@oakestra/ui/data-table',
  '!@oakestra/ui/command',
  '!@oakestra/ui/map',
  '!@oakestra/ui/location-map',
  '!@oakestra/ui/flow',
  '!@oakestra/ui/form',
  '!@oakestra/ui/*.css',
  '!@oakestra/api',
];

const packagesPattern = {
  group: allowedPackages,
  message:
    'Addons may import @oakestra/dashboard-sdk (not its /host, /federation or /style-check entries), @oakestra/ui with its documented subpaths, and @oakestra/api.',
};

export const addonImportRestrictions = {
  patterns: [packagesPattern, publicEntryPattern, sdkVitePattern],
  paths: apiFactoryPaths,
};

/**
 * Test files may additionally use the SDK's test helpers. They pull in @testing-library/react,
 * so they must stay out of the code that ships in the addon bundle.
 */
export const addonTestImportRestrictions = {
  patterns: [
    {
      ...packagesPattern,
      group: allowedPackages.map((entry) =>
        entry === SDK_TESTING_ENTRY ? `!${SDK_TESTING_ENTRY}` : entry,
      ),
    },
    publicEntryPattern,
    sdkVitePattern,
  ],
  paths: apiFactoryPaths,
};

export const addonConfigImportRestrictions = {
  patterns: [packagesPattern, publicEntryPattern],
  paths: apiFactoryPaths,
};

/**
 * The three restriction blocks for the addon in `dir` (`''` for an addon repository, a glob such
 * as `addons/*\/` in the monorepo). Later blocks win, so tests and config files come last.
 *
 * @param {string} dir prefix of every `files` glob, ending in `/` unless empty
 */
export function addonImportConfigs(dir = '') {
  return [
    {
      name: 'oakestra/addon/imports',
      files: [`${dir}**/*.{ts,tsx}`],
      rules: {
        'no-restricted-imports': 'off',
        '@typescript-eslint/no-restricted-imports': ['error', addonImportRestrictions],
      },
    },
    {
      name: 'oakestra/addon/test-imports',
      // Helpers shared by tests (a fake backend, fixtures) live in a `test` folder.
      files: [`${dir}**/*.test.{ts,tsx}`, `${dir}**/test/**/*.{ts,tsx}`],
      rules: { '@typescript-eslint/no-restricted-imports': ['error', addonTestImportRestrictions] },
    },
    {
      name: 'oakestra/addon/config-imports',
      files: [`${dir}vite.config.ts`, `${dir}vitest.config.ts`],
      rules: {
        '@typescript-eslint/no-restricted-imports': ['error', addonConfigImportRestrictions],
      },
    },
  ];
}
