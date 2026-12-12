/**
 * ESLint flat config for an Oakestra dashboard addon. In the addon's eslint.config.js:
 *
 *   import { addon } from '@oakestra/eslint-config/addon';
 *
 *   export default addon({ prefix: 'ex', tsconfigRootDir: import.meta.dirname });
 *
 * The monorepo lints its own addons/* with this very function, so what it checks is what the
 * dashboard's own addons pass.
 */
import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import { plugin } from './plugin.js';
import { addonImportConfigs } from './restrictions.js';
import { LINT_CLASS_RULES } from './rules/class-rules.js';

export { plugin };

const CODE = '**/*.{ts,tsx}';
const TESTS = ['**/*.test.{ts,tsx}', '**/test/**/*.{ts,tsx}'];
const NODE_FILES = ['vite.config.ts', 'vitest.config.ts', '**/*.{js,mjs,cjs}'];

/**
 * The conventions are warnings: they point at the dashboard's way of doing something, and an
 * addon may have a reason to differ (silence one with eslint-disable, or for class rules with the
 * build's own `oakestra-style-ignore <rule>` comment). Import rules are errors, because a wrong
 * import breaks at runtime.
 */
const conventionRules = {
  'oakestra/no-inline-color': 'warn',
  'oakestra/no-raw-fetch': 'warn',
  'oakestra/no-direct-storage': 'warn',
  'oakestra/no-raw-heading': 'warn',
  ...Object.fromEntries(LINT_CLASS_RULES.map((rule) => [`oakestra/${rule}`, 'warn'])),
};

/**
 * @param {object} options
 * @param {string} options.prefix The addon's Tailwind prefix, the `prefix` of `oakestraAddon()`.
 * @param {string} options.tsconfigRootDir Absolute directory of the addon's tsconfig.json
 *   (`import.meta.dirname` in eslint.config.js), for type-aware linting.
 * @param {boolean | object} [options.projectService] typescript-eslint's `projectService` option.
 *   A config that lints more than the addon passes its own, because typescript-eslint keeps a
 *   second set of programs for files linted with different parser options.
 * @returns {import('eslint').Linter.Config[]}
 */
export function addon({ prefix, tsconfigRootDir, projectService = true } = {}) {
  if (typeof prefix !== 'string' || !/^[a-z]+$/.test(prefix)) {
    throw new Error(
      `@oakestra/eslint-config addon(): prefix ${JSON.stringify(prefix)} is not a Tailwind ` +
        `prefix. Pass the prefix option of oakestraAddon() in vite.config.ts (lowercase letters).`,
    );
  }
  if (typeof tsconfigRootDir !== 'string' || tsconfigRootDir === '') {
    throw new Error(
      '@oakestra/eslint-config addon(): pass tsconfigRootDir: import.meta.dirname, the directory ' +
        'of the tsconfig.json that covers src/.',
    );
  }

  return [
    {
      name: 'oakestra/addon/ignores',
      ignores: ['**/node_modules/**', 'dist/**', 'coverage/**', '**/.__mf__temp/**'],
    },
    { name: 'oakestra/addon/js', ...js.configs.recommended },
    ...tseslint.configs.recommendedTypeChecked,
    {
      name: 'oakestra/addon/language',
      languageOptions: {
        parserOptions: { projectService, tsconfigRootDir },
        globals: { ...globals.browser },
      },
      rules: {
        '@typescript-eslint/consistent-type-imports': [
          'error',
          { fixStyle: 'inline-type-imports' },
        ],
        '@typescript-eslint/no-unused-vars': [
          'error',
          {
            argsIgnorePattern: '^_',
            varsIgnorePattern: '^_',
            destructuredArrayIgnorePattern: '^_',
          },
        ],
      },
    },
    {
      name: 'oakestra/addon/js-files',
      files: ['**/*.{js,mjs,cjs}'],
      ...tseslint.configs.disableTypeChecked,
    },
    {
      name: 'oakestra/addon/node-files',
      files: NODE_FILES,
      languageOptions: { globals: { ...globals.node } },
    },
    { ...reactHooks.configs.flat['recommended-latest'], files: [CODE] },
    { ...jsxA11y.flatConfigs.recommended, files: [CODE] },
    {
      // Matchers like expect.any() are typed `any` by design.
      name: 'oakestra/addon/tests',
      files: TESTS,
      rules: { '@typescript-eslint/no-unsafe-assignment': 'off' },
    },
    ...addonImportConfigs(),
    {
      name: 'oakestra/addon/conventions',
      files: [CODE],
      plugins: { oakestra: plugin },
      settings: { oakestra: { prefix } },
      rules: conventionRules,
    },
    {
      // Tests stub fetch and storage on purpose.
      name: 'oakestra/addon/test-conventions',
      files: TESTS,
      rules: { 'oakestra/no-raw-fetch': 'off', 'oakestra/no-direct-storage': 'off' },
    },
  ];
}

export default addon;
