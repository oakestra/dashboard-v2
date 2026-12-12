import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Test helper shared by components-docs.test.ts and stories-coverage.test.ts. Not an entry, so it
// is never built or published.

const packageJson = JSON.parse(
  readFileSync(join(import.meta.dirname, '../package.json'), 'utf8'),
) as { exports: Record<string, string> };

/** Every entry an addon can import. `package.json` is the list, so a new subpath is picked up. */
export const entries = Object.entries(packageJson.exports)
  .filter(([, target]) => /^\.\/src\/[\w-]+\.ts$/.test(target))
  .map(([specifier, target]) => ({
    specifier: specifier === '.' ? '@oakestra/ui' : `@oakestra/ui/${specifier.slice(2)}`,
    file: target.slice('./src/'.length),
  }));

/**
 * The runtime exports of an entry: every name in an `export { ... }` list except the ones marked
 * `type` (types and `...Props` interfaces are covered by their component). The entries only
 * re-export by name; `export *` would hide names from this reader, so it throws on one.
 */
export function runtimeExports(file: string): string[] {
  const source = readFileSync(join(import.meta.dirname, file), 'utf8').replace(/\/\/.*$/gm, '');
  if (/export\s+\*/.test(source)) {
    throw new Error(`${file} must list its exports by name, not with export *`);
  }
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
