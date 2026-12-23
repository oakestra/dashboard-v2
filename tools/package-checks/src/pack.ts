/**
 * Packs the published packages the way a publish does, for `pnpm pack:check` and
 * `pnpm pack:local`.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { publishedPackageDirs, repoRoot } from './packages.ts';

export interface PackedPackage {
  name: string;
  version: string;
  /** Absolute path of the tarball. */
  tarball: string;
}

/**
 * Packs every published package into `destination` and returns them in publish order. pnpm, not
 * npm, packs: it runs `prepack` (the tsdown build of `dist/`), applies `publishConfig` and turns
 * `workspace:` ranges into versions, exactly as a publish would. Tarballs of earlier runs are
 * replaced, whatever their version, so the directory can be reused and an addon's `deps:local` finds
 * one per package.
 */
export function packPublishedPackages(
  destination: string,
  { quiet = false }: { quiet?: boolean } = {},
): PackedPackage[] {
  mkdirSync(destination, { recursive: true });
  return publishedPackageDirs.map((relativeDir) => {
    const dir = resolve(repoRoot, relativeDir);
    const { name, version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      name: string;
      version: string;
    };
    // `@oakestra/dashboard-sdk` -> `oakestra-dashboard-sdk-0.1.0.tgz`, pnpm's naming.
    const base = `${name.replace(/^@/, '').replace('/', '-')}-`;
    const file = `${base}${version}.tgz`;
    for (const old of readdirSync(destination)) {
      if (old.startsWith(base) && /^\d.*\.tgz$/.test(old.slice(base.length))) {
        rmSync(join(destination, old));
      }
    }
    if (!quiet) console.log(`\n$ pnpm pack  (in ${dir})`);
    execFileSync('pnpm', ['pack', '--pack-destination', destination], {
      cwd: dir,
      stdio: quiet ? ['ignore', 'ignore', 'inherit'] : 'inherit',
    });
    if (!readdirSync(destination).includes(file)) {
      throw new Error(`pnpm pack did not write ${file} for ${name} into ${destination}`);
    }
    return { name, version, tarball: join(destination, file) };
  });
}
