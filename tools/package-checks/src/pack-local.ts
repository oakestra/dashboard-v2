/**
 * Packs the published packages into a directory, for working on an addon together with unreleased
 * changes to the SDK, the UI library or the lint preset. An addon made with `pnpm create:addon --dir`
 * installs them with its `deps:local` script; for any other the overrides are printed.
 *
 * Usage: `pnpm pack:local [--dir <directory>]`, default `.local-packages/` in the repository
 * (git-ignored). Run it, and `deps:local`, again after every change.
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

// `deps:local` reads .local-packages of a checkout, so it can't find tarballs written elsewhere.
const withScript =
  args.dir === undefined
    ? `
In an addon made with pnpm create:addon --dir run this, after every pack:local again:

  DASHBOARD_DIR=${repoRoot} pnpm deps:local

pnpm deps:published goes back to the published versions. For any other addon:
`
    : '';

// pnpm 12 reads overrides from pnpm-workspace.yaml only; a `pnpm.overrides` field in
// package.json is ignored and the install then asks the registry for the unpublished packages.
console.log(`
Packed into ${destination}:
${packed.map(({ name, version }) => `  ${name}@${version}`).join('\n')}
${withScript}
Add these overrides to the pnpm-workspace.yaml of the addon and run pnpm install. After every later
pack:local run pnpm update "@oakestra/*", a plain install keeps the old tarball. Remove them before
committing: the paths only exist on this machine.

overrides:
${packed.map(({ name, tarball }) => `  '${name}': 'file:${tarball}'`).join('\n')}
`);
