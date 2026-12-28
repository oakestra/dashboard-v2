import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { addonImportConfigs, apiFactoryPaths, hostOnlyPaths } from './restrictions.js';

const packages = new URL('../', import.meta.url);

/** Names (types included) that `packages/<dir>/src/index.ts` exports. */
function rootExports(dir) {
  const file = fileURLToPath(new URL(`${dir}/src/index.ts`, packages));
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
  return source.statements
    .filter(ts.isExportDeclaration)
    .flatMap(({ exportClause }) =>
      exportClause && ts.isNamedExports(exportClause) ? exportClause.elements : [],
    )
    .map((element) => element.name.text);
}

describe('restricted names', () => {
  // After a rename the ban would silently stop working.
  it.each(hostOnlyPaths.map((entry) => [entry.name, entry.importNames]))(
    '%s exports %j',
    (name, importNames) => {
      const exported = new Set(rootExports(name.replace('@oakestra/', '')));
      expect(importNames.filter((importName) => !exported.has(importName))).toEqual([]);
    },
  );

  it('@oakestra/api exports the client factories', async () => {
    // Its index re-exports with `export *`, and the factories are all runtime names.
    const api = await import('../api/src/index.ts');
    expect(Object.keys(api)).toEqual(expect.arrayContaining(apiFactoryPaths[0].importNames));
  });

  it('covers every part of the sidebar', () => {
    const banned = hostOnlyPaths.flatMap((entry) => entry.importNames);
    const parts = rootExports('ui').filter((name) => /^Sidebar(?!.*Props$)/.test(name));
    expect(parts.filter((name) => !banned.includes(name))).toEqual([]);
  });
});

describe('the published preset', () => {
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [tseslint.configs.base, ...addonImportConfigs()],
  });
  const lint = async (code, filePath = 'src/x.ts') => {
    const [result] = await eslint.lintText(code, { filePath });
    return result.messages.map(({ message }) => message);
  };

  it('names the alternative for a host-only import, in code and in tests', async () => {
    const context = "import { useHostContext } from '@oakestra/dashboard-sdk';";
    for (const file of ['src/x.ts', 'src/x.test.ts']) {
      expect(await lint(context, file)).toEqual([expect.stringContaining('useCurrentUser()')]);
    }
    expect(await lint("import { toast } from '@oakestra/ui';")).toEqual([
      expect.stringContaining('useNotify()'),
    ]);
    expect(await lint("import type { HostContextValue } from '@oakestra/dashboard-sdk';")).toEqual([
      expect.stringContaining('Host only'),
    ]);
    // Every group of one package applies, not only the first.
    expect(
      await lint("import { SidebarMenu, setMapStyles, preferenceKey } from '@oakestra/ui';"),
    ).toHaveLength(2);
  });

  it('leaves the rest of both packages alone', async () => {
    expect(
      await lint(
        "import { useNotify, type AddonContextValue } from '@oakestra/dashboard-sdk';\n" +
          "import { Page, UnsavedChangesGuard } from '@oakestra/ui';",
      ),
    ).toEqual([]);
    expect(
      await lint(
        "import { preferenceKey, renderAddon } from '@oakestra/dashboard-sdk/testing';",
        'src/x.test.ts',
      ),
    ).toEqual([]);
  });
});
