/**
 * Runs after `changeset version` (the root `version-packages` script): copies the new package
 * versions into the constants that repeat them, and into their lines of the API reports.
 *
 * `changeset version` only rewrites package.json, so without this every release PR fails the
 * tests that keep `SDK_VERSION` and `UI_VERSION_FALLBACK` equal to it, and `pnpm api:check`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './packages.ts';

const versionOf = (dir: string): string =>
  (JSON.parse(readFileSync(join(repoRoot, dir, 'package.json'), 'utf8')) as { version: string })
    .version;

const sdkVersion = versionOf('packages/dashboard-sdk');
const uiVersion = versionOf('packages/ui');

const targets = [
  {
    file: 'packages/dashboard-sdk/src/version.ts',
    name: 'SDK_VERSION',
    version: sdkVersion,
    quote: "'",
  },
  {
    file: 'packages/dashboard-sdk/api-report/index.api.md',
    name: 'SDK_VERSION',
    version: sdkVersion,
    quote: '"',
  },
  {
    file: 'packages/dashboard-sdk/src/federation.ts',
    name: 'UI_VERSION_FALLBACK',
    version: uiVersion,
    quote: "'",
  },
  {
    file: 'packages/dashboard-sdk/api-report/federation.api.md',
    name: 'UI_VERSION_FALLBACK',
    version: uiVersion,
    quote: '"',
  },
];

for (const { file, name, version, quote } of targets) {
  const path = join(repoRoot, file);
  const source = readFileSync(path, 'utf8');
  const pattern = new RegExp(`(export const ${name} = ${quote})[^${quote}]*(${quote};)`, 'g');
  const matches = source.match(pattern)?.length ?? 0;
  // A renamed constant or a reformatted report must stop the release, not ship a stale value.
  if (matches !== 1)
    throw new Error(`expected one ${name} declaration in ${file}, found ${matches}`);
  writeFileSync(path, source.replace(pattern, `$1${version}$2`));
  console.log(`${file}: ${name} = ${version}`);
}
