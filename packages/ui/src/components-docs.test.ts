import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Every entry an addon can import. `package.json` is the list, so a new subpath cannot be added
// without this test asking for its documentation.
const packageJson = JSON.parse(
  readFileSync(join(import.meta.dirname, '../package.json'), 'utf8'),
) as { exports: Record<string, string> };

const entries = Object.entries(packageJson.exports)
  .filter(([, target]) => /^\.\/src\/[\w-]+\.ts$/.test(target))
  .map(([specifier, target]) => ({
    specifier: specifier === '.' ? '@oakestra/ui' : `@oakestra/ui/${specifier.slice(2)}`,
    file: target.slice('./src/'.length),
  }));

const components = readFileSync(
  join(import.meta.dirname, '../../../docs/addons/components.md'),
  'utf8',
);

/**
 * The runtime exports of an entry: every name in an `export { ... }` list except the ones marked
 * `type`. Types and `...Props` interfaces are documented through their component, so they are not
 * required. The entries only re-export by name (`export *` would hide names from this reader, so
 * the test refuses it).
 */
function runtimeExports(file: string): string[] {
  const source = readFileSync(join(import.meta.dirname, file), 'utf8').replace(/\/\/.*$/gm, '');
  expect(source, `${file} must list its exports by name, not with export *`).not.toMatch(
    /export\s+\*/,
  );
  const names: string[] = [];
  for (const block of source.matchAll(/export\s*(type\s*)?\{([^}]*)\}/g)) {
    if (block[1]) continue;
    for (const item of block[2]!.split(',')) {
      const name = item.trim();
      if (name && !name.startsWith('type ')) names.push(name);
    }
  }
  return names;
}

describe('docs/addons/components.md', () => {
  it('finds the entries of the package', () => {
    // Guards the filter above: an empty list would make the next test pass without checking.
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
