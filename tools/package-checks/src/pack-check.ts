/**
 * Proves that an addon builds outside this repository against the packed packages: packs
 * `@oakestra/api`, `@oakestra/dashboard-sdk`, `@oakestra/ui` and `@oakestra/eslint-config`
 * (prepack builds `dist/`; the same step as `pnpm pack:local`), copies `addons/example` and
 * generates a fresh addon with `pnpm create:addon --dir` (both outside the workspace), installs
 * them against the tarballs (the scaffolded one with its own `pnpm deps:local`), and runs each
 * addon's typecheck, tests and build, plus the scaffolded addon's lint.
 *
 * Usage: `pnpm pack:check [--dir <empty directory outside the repository>]`. Without `--dir` it
 * works in a fresh temp directory, removed again on success and kept on failure for inspection.
 */
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

import { packPublishedPackages } from './pack.ts';
import { repoRoot, typedPackages } from './packages.ts';

const { values: args } = parseArgs({ options: { dir: { type: 'string' } } });

const workDir = args.dir ? resolve(args.dir) : mkdtempSync(join(tmpdir(), 'oakestra-pack-check-'));
// Inside the repository pnpm would treat the copy as part of this workspace and link the
// sources again, which is exactly what this check must not do.
if (workDir === repoRoot || workDir.startsWith(repoRoot + sep)) {
  throw new Error(`--dir must be outside the repository: ${workDir}`);
}
if (args.dir && existsSync(workDir) && readdirSync(workDir).length > 0) {
  throw new Error(`--dir must be empty or missing: ${workDir}`);
}

// Where `pnpm pack:local` puts them, so that `deps:local` finds them with DASHBOARD_DIR=workDir.
const tarballDir = join(workDir, '.local-packages');
const exampleDir = join(repoRoot, 'addons/example');

function run(
  command: string,
  commandArgs: string[],
  cwd: string,
  env: Record<string, string> = {},
): void {
  console.log(`\n$ ${command} ${commandArgs.join(' ')}  (in ${cwd})`);
  execFileSync(command, commandArgs, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

interface PackageJson {
  name: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  [key: string]: unknown;
}

let succeeded = false;
try {
  // 1. Pack: the tarballs, not workspace links, are what an addon author would install.
  const tarballs = new Map(
    packPublishedPackages(tarballDir).map((packed) => [packed.name, packed.tarball]),
  );
  // 2. The example addon, copied without anything installed or built, and a fresh one from the
  // `pnpm create:addon --dir` template, so the generator cannot rot unnoticed.
  const exampleCopy = join(workDir, 'addon');
  cpSync(exampleDir, exampleCopy, {
    recursive: true,
    filter: (source) =>
      !['node_modules', 'dist', '.__mf__temp'].includes(basename(source)) || source === exampleDir,
  });
  installExample(exampleCopy, tarballs);
  verifyAddon(exampleCopy, tarballs, 'example addon', false);

  const scaffolded = join(workDir, 'scaffolded');
  run(
    'node',
    ['tools/create-addon/src/cli.ts', 'scaffold-check', '--prefix', 'sc', '--dir', scaffolded],
    repoRoot,
  );
  // Its package.json, .npmrc and pnpm-workspace.yaml stay as generated.
  run('pnpm', ['run', 'deps:local'], scaffolded, { DASHBOARD_DIR: workDir });
  verifyAddon(scaffolded, tarballs, 'scaffolded addon', true);

  succeeded = true;
  console.log(
    '\npack-check passed: the example addon and a freshly scaffolded one build against the packed packages.',
  );
} finally {
  if (succeeded && !args.dir) rmSync(workDir, { recursive: true, force: true });
  else if (!succeeded) console.error(`\npack-check failed; files are kept in ${workDir}`);
}

/**
 * Makes the copy of the example standalone and installs it: the @oakestra packages come from the
 * tarballs instead of the workspace. @oakestra/tsconfig is private and never published, so its
 * settings are inlined, which is what an addon in its own repository does as well.
 */
function installExample(addonDir: string, tarballs: Map<string, string>): void {
  const fileSpec = (name: string) =>
    `file:${relative(addonDir, tarballs.get(name)!).split(sep).join('/')}`;

  const pkgPath = join(addonDir, 'package.json');
  const pkg = readJson<PackageJson>(pkgPath);
  for (const field of ['dependencies', 'devDependencies'] as const) {
    const deps = pkg[field];
    if (!deps) continue;
    delete deps['@oakestra/tsconfig'];
    for (const name of Object.keys(deps)) {
      if (tarballs.has(name)) deps[name] = fileSpec(name);
      else if (deps[name]!.startsWith('workspace:')) {
        throw new Error(`${name} is a workspace package that is not published`);
      }
    }
  }
  writeJson(pkgPath, pkg);

  const tsconfigPath = join(addonDir, 'tsconfig.json');
  const tsconfig = readJson<{ extends?: string; compilerOptions?: object }>(tsconfigPath);
  if (tsconfig.extends !== '@oakestra/tsconfig/react.json') {
    throw new Error(`unexpected tsconfig extends in addons/example: ${tsconfig.extends}`);
  }
  const sharedConfig = (file: string) =>
    readJson<{ compilerOptions: object }>(join(repoRoot, 'packages/tsconfig', file))
      .compilerOptions;
  const { extends: _extends, ...ownConfig } = tsconfig;
  writeJson(tsconfigPath, {
    ...ownConfig,
    compilerOptions: {
      ...sharedConfig('base.json'),
      ...sharedConfig('react.json'),
      ...tsconfig.compilerOptions,
    },
  });

  // The SDK depends on @oakestra/api by version, which is not on the registry yet, so the
  // override points it at its tarball (the eslint config's peer range on the SDK likewise). The
  // release-age and build-script settings are the repository's, so the copy resolves the same set
  // of versions the workspace accepts.
  const workspaceSettings = readFileSync(join(repoRoot, 'pnpm-workspace.yaml'), 'utf8')
    .replace(/^packages:\n(?:\s+-.*\n)+/m, '')
    .trim();
  const overrides = [...tarballs.keys()].map((name) => `  '${name}': '${fileSpec(name)}'`);
  writeFileSync(
    join(addonDir, 'pnpm-workspace.yaml'),
    `${workspaceSettings}\noverrides:\n${overrides.join('\n')}\n`,
  );

  run('pnpm', ['install', '--no-frozen-lockfile'], addonDir);
}

/**
 * Checks what is installed in `addonDir` and runs what an addon author runs. `lint`: a scaffolded
 * addon has its own eslint.config.js with the published preset; the example is linted by the
 * repository's config.
 */
function verifyAddon(
  addonDir: string,
  tarballs: Map<string, string>,
  label: string,
  lint: boolean,
): void {
  console.log(`\n=== ${label} ===`);

  // Every installed @oakestra package must be the packed build, and every export in its
  // (rewritten) package.json, CSS included, must point at a file that was packed. @oakestra/api is
  // only a dependency of the SDK, so it is found next to the SDK in pnpm's virtual store.
  const directDir = (name: string) => join(addonDir, 'node_modules', name);
  const installedDir = (name: string): string => {
    if (existsSync(directDir(name))) return realpathSync(directDir(name));
    for (const other of tarballs.keys()) {
      if (!existsSync(directDir(other))) continue;
      const sibling = join(dirname(realpathSync(directDir(other))), '..', name);
      if (existsSync(sibling)) return sibling;
    }
    throw new Error(`${name} is not installed in the copy`);
  };
  const exportTargets = (target: unknown): string[] =>
    typeof target === 'string'
      ? [target]
      : target && typeof target === 'object'
        ? Object.values(target).flatMap(exportTargets)
        : [];
  for (const name of tarballs.keys()) {
    // The example has no lint setup, so the eslint config is not installed there.
    if (name === '@oakestra/eslint-config' && !lint) continue;
    const dir = installedDir(name);
    // The eslint config is plain JavaScript without a build: its packed form is the file list.
    const packedBuild =
      name === '@oakestra/eslint-config'
        ? !existsSync(join(dir, 'index.js')) && !existsSync(join(dir, 'rules/rules.test.js'))
        : !existsSync(join(dir, 'src')) && existsSync(join(dir, 'dist'));
    if (!packedBuild) {
      throw new Error(`${name} in the copy is not the packed build: ${dir}`);
    }
    const exports = readJson<{ exports?: Record<string, unknown> }>(
      join(dir, 'package.json'),
    ).exports;
    for (const [subpath, target] of Object.entries(exports ?? {})) {
      for (const file of exportTargets(target)) {
        if (!existsSync(join(dir, file))) {
          throw new Error(`${name} export ${subpath} points at missing ${file}`);
        }
      }
    }
    console.log(`${name}: ${Object.keys(exports ?? {}).length} exports, all files present`);

    // The map subpath is a shared singleton. If the packed lazy wrapper pointed at its sibling
    // file instead, a host built from the tarball would get a second copy of MapLibre.
    if (name === '@oakestra/ui') {
      const impl = readFileSync(join(dir, 'dist/components/location-map-impl.js'), 'utf8');
      if (!/from\s+["']@oakestra\/ui\/map["']/.test(impl)) {
        throw new Error(
          '@oakestra/ui: dist/components/location-map-impl.js must import "@oakestra/ui/map" by its package name',
        );
      }
    }
  }

  // The preset loads the SDK's style-check entry from dist/, which only a packed SDK exercises.
  // Before the declaration check below, whose file imports every entry, the banned ones too.
  if (lint) run('pnpm', ['run', 'lint', '--max-warnings', '0'], addonDir);

  // The addon's own typecheck skips declaration files (skipLibCheck) and only sees the entries
  // it imports. This one loads every public entry the addon can import, and through the SDK the
  // whole of @oakestra/api, with skipLibCheck off, so a broken or unresolvable declaration fails.
  const typesDir = join(addonDir, 'pack-check-types');
  mkdirSync(typesDir);
  const typeImports = typedPackages()
    .filter((published) => existsSync(directDir(published.name)))
    .flatMap((published) =>
      published.entries.map(
        (entry, index) =>
          `export type * as E${published.name.replace(/\W/g, '_')}${index} from '${
            entry.name === 'index' ? published.name : `${published.name}/${entry.name}`
          }';`,
      ),
    );
  writeFileSync(join(typesDir, 'entries.ts'), `${typeImports.join('\n')}\n`);
  writeJson(join(typesDir, 'tsconfig.json'), {
    extends: '../tsconfig.json',
    compilerOptions: { skipLibCheck: false, noEmit: true },
    include: ['entries.ts'],
  });
  run('pnpm', ['exec', 'tsc', '-p', 'pack-check-types/tsconfig.json'], addonDir);

  run('pnpm', ['run', 'typecheck'], addonDir);
  run('pnpm', ['run', 'test'], addonDir);
  run('pnpm', ['run', 'build'], addonDir);

  // What the shell reads before it loads the addon, and the file it then loads.
  const manifest = readJson<{
    metaData: { remoteEntry: { name: string } };
    oakestra?: { contract?: number; name?: string; sdk?: string };
  }>(join(addonDir, 'dist/mf-manifest.json'));
  const entry = manifest.metaData.remoteEntry.name;
  if (!/^remoteEntry-[\w-]+\.js$/.test(entry) || !existsSync(join(addonDir, 'dist', entry))) {
    throw new Error(`the manifest names no hashed remote entry of the build: ${entry}`);
  }
  const { version } = readJson<{ version: string }>(
    join(installedDir('@oakestra/dashboard-sdk'), 'package.json'),
  );
  if (manifest.oakestra?.contract !== 1 || manifest.oakestra.sdk !== `^${version}`) {
    throw new Error(
      `the manifest does not name the packed SDK: ${JSON.stringify(manifest.oakestra)}`,
    );
  }
}
