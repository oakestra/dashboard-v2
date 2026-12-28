import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { defaultAddonPort } from './options.ts';
import { listFiles, renderTemplate } from './render.ts';
import { scaffold } from './scaffold.ts';
import { readName, readPort, templateRoot } from './workspace.ts';

describe('renderTemplate', () => {
  it('replaces every occurrence', () => {
    expect(renderTemplate('__A__-__A__ __B__', { A: '1', B: '2' })).toBe('1-1 2');
  });

  it('fails on an unknown placeholder', () => {
    expect(() => renderTemplate('__NOPE__', {}, 'f.ts')).toThrow(/__NOPE__ in template f.ts/);
  });
});

describe('scaffold', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });
  const tmp = () => {
    const dir = mkdtempSync(join(tmpdir(), 'create-addon-test-'));
    dirs.push(dir);
    return dir;
  };

  it('writes a standalone addon with every placeholder filled in', () => {
    const dir = join(tmp(), 'addon');
    const { files } = scaffold({
      name: 'my-insights',
      prefix: 'ins',
      label: 'My Insights',
      template: 'full',
      port: 5180,
      explicitPort: true,
      dir,
      install: false,
    });
    expect(files).toEqual(
      expect.arrayContaining([
        'package.json',
        'tsconfig.json',
        '.gitignore',
        '.npmrc',
        '.github/workflows/ci.yml',
        'README.md',
        'dashboard.pnpmfile.mjs',
        'pnpm-workspace.yaml',
        'eslint.config.js',
        'src/index.test.tsx',
        'src/pages/ClusterDetailPage.tsx',
        'src/pages/SettingsPage.test.tsx',
        'src/widgets/ClustersWidget.tsx',
      ]),
    );
    // Only the registry: a token here would be committed.
    expect(readFileSync(join(dir, '.npmrc'), 'utf8')).not.toMatch(/^[^#\n]*_authToken/m);
    // vite.config.ts doubles as the Vitest config.
    expect(files).not.toContain('vitest.config.ts');
    for (const file of files)
      expect(readFileSync(join(dir, file), 'utf8')).not.toMatch(/__[A-Z]+__/);
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      packageManager: string;
      scripts: Record<string, string>;
    };
    expect(pkg.dependencies['@oakestra/dashboard-sdk']).toMatch(/^\^\d/);
    expect(pkg.devDependencies['@oakestra/tsconfig']).toBeUndefined();
    expect(pkg.packageManager).toMatch(/^pnpm@\d/);
    expect(pkg.scripts).toHaveProperty('deps:local');
    expect(pkg.scripts).toHaveProperty('deps:published');
    expect(pkg.devDependencies['@oakestra/eslint-config']).toMatch(/^\^\d/);
    expect(readFileSync(join(dir, 'eslint.config.js'), 'utf8')).toContain("prefix: 'ins'");
    expect(readFileSync(join(dir, 'vite.config.ts'), 'utf8')).toContain(
      "oakestraAddon({ name: 'my-insights', prefix: 'ins', port: 5180, backend })",
    );
  });

  const minimal = {
    name: 'a',
    prefix: 'a',
    label: 'A',
    template: 'minimal',
    port: defaultAddonPort('a'),
    explicitPort: false,
    install: false,
  } as const;

  it('writes one page and one test for the minimal template, without a port', () => {
    const dir = join(tmp(), 'addon');
    const { files } = scaffold({ ...minimal, dir });
    expect(files.filter((file) => file.startsWith('src/'))).toEqual([
      'src/addon.css',
      'src/index.test.tsx',
      'src/index.tsx',
      'src/pages/ClustersPage.tsx',
    ]);
    expect(readFileSync(join(dir, 'vite.config.ts'), 'utf8')).toContain(
      "oakestraAddon({ name: 'a', prefix: 'a' })",
    );
  });

  it('never writes into a non-empty directory', () => {
    const dir = tmp();
    expect(() => scaffold({ ...minimal, dir })).not.toThrow();
    expect(() => scaffold({ ...minimal, dir })).toThrow(/not empty/);
  });

  it('refuses a directory inside the repository', () => {
    const dir = join(templateRoot, '../../../zz-should-not-exist');
    expect(() => scaffold({ ...minimal, dir })).toThrow(/outside the repository/);
    expect(existsSync(dir)).toBe(false);
  });

  it('reads name and port of an addon config, for the ports already in use', () => {
    const config = "oakestraAddon({ name: 'carbon', prefix: 'co', port: 5175 })";
    expect(readName(config)).toBe('carbon');
    expect(readPort(config)).toBe(5175);
    expect(readPort("oakestraAddon({ name: 'carbon', prefix: 'co' })")).toBeUndefined();
  });

  it('template has no files the renderer skips', () => {
    expect(listFiles(join(templateRoot, 'common'))).toContain('src/addon.css');
  });
});
