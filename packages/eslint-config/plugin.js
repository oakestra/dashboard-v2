import { classRules } from './rules/class-rules.js';
import noDirectStorage from './rules/no-direct-storage.js';
import noInlineColor from './rules/no-inline-color.js';
import noRawFetch from './rules/no-raw-fetch.js';
import noRawHeading from './rules/no-raw-heading.js';

/** The `oakestra` ESLint plugin: the dashboard's conventions for addon code. */
export const plugin = {
  meta: { name: '@oakestra/eslint-config' },
  rules: {
    'no-inline-color': noInlineColor,
    'no-raw-fetch': noRawFetch,
    'no-direct-storage': noDirectStorage,
    'no-raw-heading': noRawHeading,
    ...classRules,
  },
};
