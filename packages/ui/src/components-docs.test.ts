import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { entries, runtimeExports } from './entry-exports';

const components = readFileSync(
  join(import.meta.dirname, '../../../docs/addons/components.md'),
  'utf8',
);

describe('docs/addons/components.md', () => {
  it('finds the entries of the package', () => {
    // Guards the filter in entry-exports.ts: an empty list would make the next test pass without checking.
    expect(entries.map((entry) => entry.specifier)).toEqual(
      expect.arrayContaining(['@oakestra/ui', '@oakestra/ui/form', '@oakestra/ui/data-table']),
    );
  });

  it('names every entry', () => {
    const unnamed = entries.filter((entry) => !components.includes(`\`${entry.specifier}\``));
    expect(unnamed.map((entry) => entry.specifier)).toEqual([]);
  });

  // The rule: every runtime export (component, hook, function or constant) of every entry is
  // written in backticks somewhere in the page, on its own (`Page`) or in a list. Types are exempt.
  // Add the line to the page when you export something new, or the test names what is missing.
  for (const { specifier, file } of entries) {
    it(`mentions every runtime export of ${specifier}`, () => {
      const missing = runtimeExports(file).filter((name) => !components.includes(`\`${name}\``));
      expect(missing, `Add these exports of ${specifier} to docs/addons/components.md`).toEqual([]);
    });
  }
});
