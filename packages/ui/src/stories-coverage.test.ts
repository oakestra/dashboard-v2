import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { entries, runtimeExports } from './entry-exports';

/**
 * Exports that need no story of their own. Everything else an entry exports must be imported by
 * some story from that entry, so Storybook shows every part an addon can build with.
 */
const NO_STORY: Record<string, Record<string, string>> = {
  '@oakestra/ui': {
    // Parts a story of their component already renders, or variant class functions shown through it.
    badgeVariants: 'shown by the Badge story',
    buttonVariants: 'shown by the Button story',
    toggleVariants: 'shown by the Toggle story',
    DialogOverlay: 'part of Dialog',
    DialogPortal: 'part of Dialog',
    AlertDialogOverlay: 'part of AlertDialog',
    AlertDialogPortal: 'part of AlertDialog',
    DropdownMenuPortal: 'part of DropdownMenu',
    PopoverAnchor: 'part of Popover',
    SelectScrollDownButton: 'part of Select',
    SelectScrollUpButton: 'part of Select',
    FieldTitle: 'part of Field',
    SidebarInput: 'part of Sidebar',
    SidebarMenuAction: 'part of Sidebar',
    SidebarSeparator: 'part of Sidebar',
    TooltipProvider: 'the Storybook preview and the shell provide it once',
    // Hooks and plumbing without a look of their own.
    useSidebar: 'hook',
    useIsMobile: 'hook',
    useColorScheme: 'hook',
    useDocumentTitle: 'hook',
    useFieldStatus: 'hook',
    PageChromeProvider: 'host plumbing',
    PageLink: 'a plain link without a PageChromeProvider',
    UnsavedChangesGuard: 'host plumbing',
    setMapStyles: 'host configuration',
    setMapWorkerUrl: 'host configuration',
    DEFAULT_MAP_STYLES: 'host configuration',
    // Helpers that return values, not UI.
    cn: 'helper',
    initials: 'helper',
    createToneMap: 'helper',
    humanizeState: 'helper',
    copyText: 'helper',
    downloadJson: 'helper',
    downloadText: 'helper',
    BYTES_PER_MB: 'constant',
    formatAge: 'formatter',
    formatBytes: 'formatter',
    formatCount: 'formatter',
    formatDate: 'formatter',
    formatDateTime: 'formatter',
    formatDuration: 'formatter',
    formatLegacyDate: 'formatter',
    formatMegabytes: 'formatter',
    formatPercent: 'formatter',
    formatRelativeTime: 'formatter',
    parseLegacyDate: 'parser',
    plural: 'helper',
  },
  '@oakestra/ui/chart': {
    useChartColors: 'hook',
  },
  '@oakestra/ui/chart-primitives': {
    ChartStyle: 'rendered by ChartContainer',
  },
  '@oakestra/ui/flow': {
    LazyFlowGraph: 'FlowGraph without its own Suspense',
  },
  '@oakestra/ui/location-map': {
    LazyLocationMap: 'LocationMap without its own Suspense',
    toMapLocation: 'helper',
  },
  '@oakestra/ui/form': {
    countDirty: 'helper',
    countErrors: 'helper',
    focusFirstInvalid: 'helper',
  },
};

const storiesDir = join(import.meta.dirname, '../stories');

function storyFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return storyFiles(path);
    return /\.stories\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/**
 * Names each entry's stories import, keyed by the entry file (`index.ts`, `chart.ts`). Stories
 * import the public entries only (`../../src`, `../../src/chart`), so the import path names the
 * entry. Counting imports, not mentions, keeps a name in a comment or a story title from passing.
 */
function importedByStories(): Map<string, Set<string>> {
  const imported = new Map<string, Set<string>>();
  for (const path of storyFiles(storiesDir)) {
    const source = readFileSync(path, 'utf8');
    for (const match of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
      const target = relative(join(import.meta.dirname), join(path, '..', match[2]!));
      if (target.startsWith('..')) continue;
      const file = `${target === '' ? 'index' : target}.ts`;
      const names = imported.get(file) ?? new Set<string>();
      for (const item of match[1]!.split(',')) {
        const name = item.trim();
        if (name && !name.startsWith('type ')) names.add(name);
      }
      imported.set(file, names);
    }
  }
  return imported;
}

describe('Storybook coverage', () => {
  const imported = importedByStories();

  it('reads the stories', () => {
    // Guards the parsing above: nothing found would make every check below fail for the wrong
    // reason, or pass if all entries were exempt.
    expect(imported.get('index.ts')?.size).toBeGreaterThan(50);
  });

  for (const { specifier, file } of entries) {
    const exempt = NO_STORY[specifier] ?? {};

    it(`shows every export of ${specifier} in a story`, () => {
      const seen = imported.get(file) ?? new Set<string>();
      const missing = runtimeExports(file).filter((name) => !seen.has(name) && !(name in exempt));
      expect(
        missing,
        `Write a story in packages/ui/stories for these exports of ${specifier}, or add them to NO_STORY with a reason`,
      ).toEqual([]);
    });

    it(`exempts only real exports of ${specifier}`, () => {
      const exported = new Set(runtimeExports(file));
      expect(Object.keys(exempt).filter((name) => !exported.has(name))).toEqual([]);
    });
  }

  it('exempts only known entries', () => {
    const known = new Set(entries.map((entry) => entry.specifier));
    expect(Object.keys(NO_STORY).filter((specifier) => !known.has(specifier))).toEqual([]);
  });
});
