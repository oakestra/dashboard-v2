import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const src = dirname(fileURLToPath(import.meta.url));

/** Files of the SDK that `name` loads at runtime, itself included. Type imports load nothing. */
function runtimeFiles(name: string, seen = new Set<string>()): Set<string> {
  if (seen.has(name)) return seen;
  seen.add(name);
  const file = [`${name}.ts`, `${name}.tsx`].map((path) => join(src, path)).find(existsSync);
  const code = readFileSync(file ?? join(src, name), 'utf8');
  for (const [, imported] of code.matchAll(
    /^(?:import|export)\b(?! type\b)[^;]*? from '\.\/([^']+)';/gm,
  )) {
    runtimeFiles(imported!, seen);
  }
  return seen;
}

// The shell bundles ./host next to the shared root module. A context object reached from here would
// be a second one, which nothing provides.
it('keeps React contexts out of ./host', () => {
  const files = runtimeFiles('host');
  expect(files).toContain('addon-routes');
  expect(files).not.toContain('context');
  expect(files).not.toContain('hooks');
  expect(runtimeFiles('index')).toContain('context');
});

it('does not declare @oakestra/ui, which would load all its entries with the first page', () => {
  const manifest = JSON.parse(readFileSync(join(src, '../package.json'), 'utf8')) as {
    dependencies: object;
    peerDependencies: object;
  };
  expect(Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })).not.toContain(
    '@oakestra/ui',
  );
});

it('loads the optional @oakestra/ui from ./testing only', () => {
  expect(runtimeFiles('testing')).toContain('test-page-chrome');
  expect(runtimeFiles('index')).not.toContain('test-page-chrome');
  expect(runtimeFiles('host')).not.toContain('test-page-chrome');
});
