/**
 * Packs the published packages into a directory and prints the overrides an addon repository
 * pastes into its pnpm-workspace.yaml to build against them, for working on an addon together
 * with unreleased changes to the SDK, the UI library or the lint preset.
 *
 * Usage: `pnpm pack:local [--dir <directory>]`, default `.local-packages/` in the repository
 * (git-ignored). Run it again after every change; the tarball names stay the same, so the addon
 * only needs `pnpm update "@oakestra/*"`. A plain `pnpm install` keeps the copy its lockfile
 * pinned by integrity and reports "already up to date".
 *
 * Tarballs instead of `link:`: a link resolves the package's own dependencies from this
 * repository's node_modules, so the addon would bundle a second React and a second router next
 * to the shared singletons the shell provides, and its build would see the packages' sources
 * instead of the published `dist/`.
 */
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { packPublishedPackages } from './pack.ts';
import { repoRoot } from './packages.ts';

const { values: args } = parseArgs({ options: { dir: { type: 'string' } } });
const destination = resolve(args.dir ?? resolve(repoRoot, '.local-packages'));

const packed = packPublishedPackages(destination, { quiet: true });

const specs = Object.fromEntries(packed.map(({ name, tarball }) => [name, `file:${tarball}`]));

// pnpm 12 reads overrides from pnpm-workspace.yaml only; a `pnpm.overrides` field in
// package.json is ignored and the install then asks the registry for the unpublished packages.
console.log(`
Packed into ${destination}:
${packed.map(({ name, version }) => `  ${name}@${version}`).join('\n')}

Add this to pnpm-workspace.yaml in the addon's repository (create the file if it has none). The
overrides apply to the addon's own dependencies and to the packages' dependencies on each other
(the SDK on @oakestra/api, the lint preset on the SDK), so package.json can keep its ranges:

overrides:
${packed.map(({ name, tarball }) => `  '${name}': 'file:${tarball}'`).join('\n')}

The same as package.json specifiers, for a dependency the addon does not have yet:

${JSON.stringify(specs, null, 2)}

Then run pnpm install in the addon. After every later pnpm pack:local run
pnpm update "@oakestra/*" there instead: a plain install keeps the old tarball. Remove the overrides
before committing: the paths only exist on this machine.
`);
