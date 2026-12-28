import { describe, expect, it } from 'vitest';

import {
  assertValidPrefix,
  checkClassPrefix,
  collectClassNames,
  collectSelectors,
  describePrefixProblem,
  findClassIssues,
  findUnusedClasses,
  formatClassIssues,
  scanClasses,
  type ClassIssue,
} from './css-prefix';

const unprefixed = (css: string) => checkClassPrefix(css, 'ex').unprefixed;

describe('checkClassPrefix', () => {
  it.each([
    String.raw`.ex\:hidden{display:none}`,
    String.raw`.ex\:dark\:x:is(.dark *){color:red}`,
    String.raw`.ex\:space-y-4>:not(:last-child){margin:0}`,
    String.raw`:where(.ex\:space-y-4>:not(:last-child)){margin:0}`,
    String.raw`.ex\:grid-cols-\[auto_1fr\]{grid-template-columns:auto 1fr}`,
    String.raw`.ex\:w-1\.5{width:.375rem}`,
    String.raw`.ex\3a flex{display:flex}`,
    String.raw`.dark .ex\:x{color:red}`,
    String.raw`:root,:host{--ex-spacing:.25rem}`,
    '*,:before,:after,::backdrop{--tw-border-style:solid}',
    // Inside an element of the addon, whosever class it is.
    String.raw`.ex\:x .xterm{color:red}`,
    String.raw`.ex\:x>.a+.b{color:red}`,
    String.raw`.ex\:\[\&_\.foo\]\:flex .foo{display:flex}`,
    String.raw`:is(.ex\:a,.ex\:b) .foo{color:red}`,
    String.raw`.ex\:t{.xterm{color:red}&:hover>.a{color:red}@media print{.b{.c{color:red}}}}`,
    // The element itself is the addon's, whatever else it must match.
    String.raw`.ex\:x:has(.foo){color:red}`,
  ])('accepts %s', (css) => {
    expect(unprefixed(css)).toEqual([]);
  });

  it.each([
    String.raw`.dark\:hidden`,
    '.-mt-2',
    String.raw`.\[mask-type\:alpha\]`,
    String.raw`.\@container`,
    '.hidden',
    ':where(.space-y-4>*)',
    String.raw`.hidden .ex\:x`,
    String.raw`.hidden .ex\:x .foo`,
    String.raw`.ex\:x+.hidden`,
    String.raw`.ex\:x~.a .b`,
    String.raw`:is(.ex\:x,.a) .hidden`,
    String.raw`:not(.ex\:x) .hidden`,
    String.raw`.hidden:not(.ex\:x)`,
    String.raw`.exx\:flex`,
    String.raw`.e\:flex`,
    'div.hidden',
  ])('rejects %s', (selector) => {
    expect(unprefixed(`${selector}{display:none}`)).toEqual([selector]);
  });

  it('checks every selector of a list and of nested rules', () => {
    expect(unprefixed(String.raw`.ex\:a,.hidden,.ex\:b{color:red}`)).toEqual(['.hidden']);
    expect(
      unprefixed(String.raw`.ex\:card{.title &{x:y}&+.next{x:y}~.last{x:y}}.box{.title{x:y}}`),
    ).toEqual(['.title &', '&+.next', '~.last', '.box', '.title']);
  });

  it('reads minified Tailwind output with at-rules', () => {
    const css = String.raw`@layer theme{:root,:host{--ex-spacing:.25rem}}@layer utilities{.ex\:flex{display:flex}@media (min-width:40rem){.ex\:md\:flex{display:flex}.md\:hidden{display:none}}@supports (display:grid){.grid{display:grid}}}@property --tw-x{syntax:"*";inherits:false}@keyframes spin{12.5%{opacity:.5}to{transform:rotate(360deg)}}`;
    expect(checkClassPrefix(css, 'ex')).toEqual({
      unprefixed: [String.raw`.md\:hidden`, '.grid'],
      global: [],
      prefixed: 2,
    });
  });

  it('ignores comments, strings and declarations', () => {
    const css = [
      '/*! tailwindcss v4.3.3 | MIT License | https://tailwindcss.com */',
      '/* .hidden { display: none } */',
      String.raw`.ex\:a::before{content:".hidden{";background:url(a.png)}`,
      String.raw`.ex\:b[data-file$=".pdf"]{color:red}`,
      "a[href*='x.com']{color:red}",
    ].join('\n');
    expect(unprefixed(css)).toEqual([]);
  });

  it('reports a selector once', () => {
    expect(unprefixed('.hidden{display:none}@media print{.hidden{display:block}}')).toEqual([
      '.hidden',
    ]);
  });
});

describe('rules without a class', () => {
  const global = (css: string) => checkClassPrefix(css, 'ex').global;

  it.each([
    'body{margin:20px}',
    '*{box-sizing:content-box}',
    ':root{--primary:red}',
    ':root{--ex-a:1;--primary:red}',
    'button{all:unset}',
    '[hidden]{display:block}',
    '.dark{--background:black}',
    '@layer base{@media print{a{color:red}}}',
  ])('reports %s', (css) => {
    expect(global(css)).toHaveLength(1);
  });

  it.each([
    '*,:before,:after,::backdrop{--tw-border-style:solid}',
    ':root,:host{--ex-spacing:.25rem;--ex-text-sm:.875rem}',
    '@property --tw-x{syntax:"*";inherits:false}',
    '@font-face{font-family:x;src:url(x.woff2)}',
    '@keyframes spin{0%{opacity:.5}to{transform:rotate(360deg)}}',
    '@-webkit-keyframes spin{from{opacity:.5}}',
    String.raw`.ex\:prose p{margin:0}`,
    String.raw`.ex\:prose{p{margin:0}@media print{&:hover{color:red}}}`,
  ])('accepts %s', (css) => {
    expect(global(css)).toEqual([]);
  });

  it('names the usual cause, next to the unprefixed classes', () => {
    const css = String.raw`.ex\:a{x:y}.hidden{x:y}body{margin:0}`;
    const message = describePrefixProblem('a.css', 'ex', checkClassPrefix(css, 'ex'));
    expect(message).toContain('a.css: 1 class selector without');
    expect(message).toContain('a.css: 1 selector without any class:\n  body\n');
    expect(message).toContain("not 'tailwindcss'");
  });
});

describe('allowed classes of a library', () => {
  const check = (css: string) => checkClassPrefix(css, 'ex', ['xterm', /^cm-/g]);

  it('accepts rules on elements of the library', () => {
    expect(
      check('.xterm{x:y}pre.xterm.focus{x:y}.xterm .cursor{x:y}.cm-editor .cm-line{x:y}'),
    ).toEqual({ unprefixed: [], global: [], prefixed: 0 });
  });

  it('still reports other classes and rules without a class', () => {
    expect(check('.hidden .xterm{x:y}.xterm-viewport{x:y}textarea{x:y}')).toMatchObject({
      unprefixed: ['.hidden .xterm', '.xterm-viewport'],
      global: ['textarea'],
    });
  });

  it('is named in the message about unprefixed classes', () => {
    for (const css of ['.xterm{x:y}', String.raw`.ex\:a{x:y}.xterm{x:y}`]) {
      expect(describePrefixProblem('a.css', 'ex', checkClassPrefix(css, 'ex'))).toContain(
        'allowedClasses',
      );
    }
  });
});

describe('collectSelectors', () => {
  it('skips at-rule preludes and splits lists outside parentheses', () => {
    expect(collectSelectors('@media (min-width:1px){a:is(.b,.c),d{x:y}}')).toEqual([
      'a:is(.b,.c)',
      'd',
    ]);
  });
});

describe('describePrefixProblem', () => {
  it('is undefined for a clean stylesheet', () => {
    expect(
      describePrefixProblem('a.css', 'ex', checkClassPrefix(String.raw`.ex\:a{x:y}`, 'ex')),
    ).toBeUndefined();
  });

  it('lists the offending selectors with the file and how to fix them', () => {
    const message = describePrefixProblem(
      'assets/src.css',
      'ex',
      checkClassPrefix(String.raw`.ex\:a{x:y}.card-title{x:y}.hidden{x:y}`, 'ex'),
    );
    expect(message).toContain('assets/src.css: 2 class selectors without the addon prefix "ex:"');
    expect(message).toContain('\n  .card-title\n  .hidden\n');
    expect(message).toContain('@utility');
  });

  it('cuts long lists', () => {
    const css = String.raw`.ex\:a{x:y}` + [...Array(25).keys()].map((i) => `.c${i}{x:y}`).join('');
    const message = describePrefixProblem('a.css', 'ex', checkClassPrefix(css, 'ex'))!;
    expect(message).toContain('  .c19\n  ... and 5 more');
    expect(message).not.toContain('.c20');
  });

  it('names a prefix that differs from the configured one', () => {
    const css = String.raw`.ins\:flex{x:y}.ins\:md\:hidden{x:y}.ins\:dark\:x:is(.dark *){x:y}`;
    const message = describePrefixProblem('a.css', 'ex', checkClassPrefix(css, 'ex'));
    expect(message).toMatch(/^a\.css: no class selector carries the configured prefix "ex:"/);
    expect(message).toContain('all of them start with "ins:"');
    expect(message).toContain("prefix: 'ins' in oakestraAddon()");
    expect(message).not.toContain('\n');
  });

  it('points at addon.css when nothing is prefixed', () => {
    const css = String.raw`.flex{x:y}.md\:hidden{x:y}.dark\:x{x:y}`;
    const message = describePrefixProblem('a.css', 'ex', checkClassPrefix(css, 'ex'));
    expect(message).toContain('no class selector carries the prefix "ex:" (3 without it');
    expect(message).toContain("@import '@oakestra/ui/addon-theme.css' layer(theme) prefix(ex);");
  });
});

describe('assertValidPrefix', () => {
  it('accepts lowercase letters', () => {
    expect(() => assertValidPrefix('ex')).not.toThrow();
  });

  it.each(['', 'Ex', 'ex1', 'my-addon', 'ex:', ' ex', undefined])('rejects %j', (prefix) => {
    expect(() => assertValidPrefix(prefix)).toThrow(/lowercase letters a-z only/);
  });
});

/** The issues of one class written in a JSX attribute, as `rule candidate -> suggestion`. */
const issuesOf = (className: string, prefix = 'ex') =>
  findClassIssues(`<div className="${className}" />`, prefix, 'a.tsx').map(
    ({ rule, candidate, suggestion }) =>
      `${rule} ${candidate}${suggestion === undefined ? '' : ` -> ${suggestion}`}`,
  );

describe('findClassIssues', () => {
  it.each([
    ['sm:ex:flex', 'misplaced-prefix sm:ex:flex -> ex:sm:flex'],
    ['hover:ex:bg-muted', 'misplaced-prefix hover:ex:bg-muted -> ex:hover:bg-muted'],
    ['dark:md:ex:p-2', 'misplaced-prefix dark:md:ex:p-2 -> ex:dark:md:p-2'],
    // The three bugs the audit of the real addons found.
    ['sm:oas:grid-cols-2', 'misplaced-prefix sm:oas:grid-cols-2 -> oas:sm:grid-cols-2', 'oas'],
    ['hover:oai:bg-muted', 'misplaced-prefix hover:oai:bg-muted -> oai:hover:bg-muted', 'oai'],
    ['sm:mcp:flex-row', 'misplaced-prefix sm:mcp:flex-row -> mcp:sm:flex-row', 'mcp'],
    [
      'data-[state=open]:ex:block',
      'misplaced-prefix data-[state=open]:ex:block -> ex:data-[state=open]:block',
    ],
  ])('reports the misplaced prefix of %s', (className, expected, prefix = 'ex') => {
    expect(issuesOf(className, prefix)).toEqual([expected]);
  });

  it.each([
    ['ex:flex!', 'important ex:flex! -> ex:flex'],
    ['ex:md:!hidden', 'important ex:md:!hidden -> ex:md:hidden'],
    ['!ex:flex', 'important !ex:flex -> ex:flex'],
  ])('reports !important in %s', (className, expected) => {
    expect(issuesOf(className)).toEqual([expected]);
  });

  it.each([
    'ex:bg-[#fff]',
    'ex:text-[#1a2b3c]/50',
    'ex:text-[rgb(10,20,30)]',
    'ex:border-[oklch(0.5_0.1_200)]',
    'ex:bg-[color:red]',
    'ex:hover:ring-[hsl(10_50%_50%)]',
    'ex:shadow-[0_1px_2px_rgba(0,0,0,.4)]',
    'ex:bg-[color-mix(in_oklab,var(--primary),#fff)]',
  ])('reports the literal color in %s', (className) => {
    expect(issuesOf(className)).toEqual([`arbitrary-color ${className}`]);
  });

  it.each([
    'ex:bg-[var(--chart-1)]',
    'ex:text-(--muted-foreground)',
    'ex:bg-(color:--primary)',
    'ex:bg-[color:var(--primary)]',
    'ex:bg-[color-mix(in_oklab,var(--primary)_10%,transparent)]',
    'ex:bg-[oklch(from_var(--primary)_0.9_c_h)]',
    'ex:border-[2px]',
    'ex:bg-[url(/a.svg#x)]',
    'ex:grid-cols-[auto_1fr]',
    'ex:text-[length:var(--text-sm)]',
  ])('accepts %s', (className) => {
    expect(issuesOf(className)).toEqual([]);
  });

  it.each([
    ['ex:text-[13px]', 'ex:text-sm'],
    ['ex:text-[0.7rem]', 'ex:text-xs'],
    ['ex:md:text-[18px]/6', 'ex:md:text-lg'],
    ['ex:text-[length:12px]', 'ex:text-xs'],
    ['ex:text-[clamp(1rem,2vw,2rem)]', undefined],
  ])('reports the arbitrary font size %s', (className, suggestion) => {
    expect(issuesOf(className)).toEqual([
      `arbitrary-font-size ${className}${suggestion === undefined ? '' : ` -> ${suggestion}`}`,
    ]);
  });

  it.each([
    ['ex:bg-red-500', 'ex:bg-destructive'],
    ['ex:text-slate-400', 'ex:text-muted-foreground'],
    ['ex:border-zinc-200', 'ex:border-border'],
    ['ex:dark:bg-amber-950/40', 'ex:dark:bg-warning'],
    ['ex:fill-emerald-600', 'ex:fill-success'],
    ['ex:ring-offset-sky-50', 'ex:ring-offset-info'],
  ])('reports the default palette in %s', (className, suggestion) => {
    expect(issuesOf(className)).toEqual([`default-palette ${className} -> ${suggestion}`]);
  });

  it('reports a gradient stop in the default palette under both rules', () => {
    expect(issuesOf('ex:from-fuchsia-500')).toEqual([
      'default-palette ex:from-fuchsia-500 -> ex:from-chart-1',
      'gradient ex:from-fuchsia-500',
    ]);
  });

  it.each([
    'ex:bg-white',
    'ex:text-black',
    'ex:bg-muted',
    'ex:text-destructive',
    'ex:bg-chart-3/20',
    'ex:text-red',
    'ex:bg-red-550',
  ])('accepts the color %s', (className) => {
    expect(issuesOf(className)).toEqual([]);
  });

  it.each([
    'ex:bg-gradient-to-r',
    'ex:bg-linear-to-b',
    'ex:-bg-linear-45',
    'ex:bg-radial',
    'ex:bg-conic-180',
    'ex:via-primary',
    'ex:to-transparent',
  ])('reports the gradient %s', (className) => {
    expect(issuesOf(className)).toEqual([`gradient ${className}`]);
  });

  it.each([
    ['ex:shadow-sm', 'ex:shadow-xs'],
    ['ex:shadow-md', 'ex:shadow-xs'],
    ['ex:hover:shadow-2xl', 'ex:hover:shadow-xs'],
    ['ex:drop-shadow-lg', 'ex:drop-shadow-xs'],
  ])('reports the heavy shadow %s', (className, suggestion) => {
    expect(issuesOf(className)).toEqual([`heavy-shadow ${className} -> ${suggestion}`]);
  });

  it.each(['ex:shadow-xs', 'ex:shadow-2xs', 'ex:shadow-none', 'ex:shadow'])(
    'accepts %s',
    (className) => {
      expect(issuesOf(className)).toEqual([]);
    },
  );

  it('reads single-quoted, double-quoted and template strings with the line of each class', () => {
    const source = [
      "const a = 'ex:flex sm:ex:grid';",
      'const b = "ex:p-2";',
      'const c = `ex:gap-2',
      '  ${open ? "hover:ex:underline" : `md:ex:hidden`} ex:text-[#000]`;',
    ].join('\n');
    expect(findClassIssues(source, 'ex', 'a.ts').map((i) => `${i.line} ${i.candidate}`)).toEqual([
      '1 sm:ex:grid',
      '4 hover:ex:underline',
      '4 md:ex:hidden',
      '4 ex:text-[#000]',
    ]);
  });

  it('skips classes glued to an interpolation', () => {
    expect(findClassIssues('const a = `sm:ex:${x} ${y}:ex:flex`;', 'ex', 'a.ts')).toEqual([]);
  });

  it('ignores comments, module specifiers, URLs and prose', () => {
    const source = [
      "import x from 'sm:ex:flex';",
      "const y = import('md:ex:flex');",
      '// className="sm:ex:flex"',
      '/* hover:ex:underline */',
      "const url = 'http://sm:ex:flex/';",
      "const text = 'Note: ex: this is sm: ex: prose, see sm:ex:flex.';",
      "const key = 'Sm:ex:Flex';",
      '<p>The addon\'s settings, "sm:ex:flex" quoted</p>',
    ].join('\n');
    expect(findClassIssues(source, 'ex', 'a.tsx').map((i) => `${i.line} ${i.candidate}`)).toEqual([
      '8 sm:ex:flex',
    ]);
  });

  it('only looks at classes with the configured prefix', () => {
    expect(issuesOf('sm:flex bg-red-500 shadow-lg sm:ins:flex')).toEqual([]);
  });

  it('reports every issue of a class and each class once per line', () => {
    expect(issuesOf('sm:ex:bg-red-500! sm:ex:bg-red-500!')).toEqual([
      'misplaced-prefix sm:ex:bg-red-500! -> ex:sm:bg-red-500!',
      'important sm:ex:bg-red-500! -> ex:sm:bg-red-500',
      'default-palette sm:ex:bg-red-500! -> ex:sm:bg-destructive',
    ]);
  });

  it('carries the message, file and line', () => {
    const [issue] = findClassIssues('\n\nconst a = "ex:shadow-lg";', 'ex', 'src/a.ts');
    expect(issue).toEqual({
      file: 'src/a.ts',
      line: 3,
      candidate: 'ex:shadow-lg',
      rule: 'heavy-shadow',
      message: expect.stringContaining('shadow-xs') as unknown,
      suggestion: 'ex:shadow-xs',
    });
  });
});

describe('oakestra-style-ignore', () => {
  const lines = (source: string) =>
    findClassIssues(source, 'ex', 'a.tsx').map((i) => `${i.line} ${i.rule}`);

  it('silences every rule on its own line and the next one', () => {
    expect(
      lines(
        [
          '// oakestra-style-ignore',
          'const a = "sm:ex:bg-red-500";',
          'const b = "ex:shadow-lg"; // oakestra-style-ignore',
          'const c = "ex:shadow-lg";',
          '',
          'const d = "ex:shadow-lg";',
        ].join('\n'),
      ),
    ).toEqual(['6 heavy-shadow']);
  });

  it('silences only the named rules', () => {
    expect(
      lines(
        [
          '// oakestra-style-ignore default-palette, important: the e2e probe',
          'const a = "sm:ex:bg-red-500!";',
        ].join('\n'),
      ),
    ).toEqual(['2 misplaced-prefix']);
  });

  it('works as a JSX comment spanning lines', () => {
    expect(
      lines(
        [
          '{/* The probe of the e2e test.',
          '    oakestra-style-ignore default-palette */}',
          '<div className="ex:bg-fuchsia-50" />',
          '<div className="ex:bg-fuchsia-50" />',
        ].join('\n'),
      ),
    ).toEqual(['4 default-palette']);
  });

  it('applies to unused-class too', () => {
    const { candidates } = scanClasses(
      [
        '// oakestra-style-ignore unused-class',
        'const a = "ex:nope";',
        'const b = "ex:nada";',
      ].join('\n'),
      'ex',
      'a.ts',
    );
    expect(findUnusedClasses(candidates, ['.ex\\:flex{}']).map((i) => i.candidate)).toEqual([
      'ex:nada',
    ]);
  });
});

describe('collectClassNames', () => {
  it('unescapes Tailwind selectors', () => {
    const css = String.raw`@layer utilities{.ex\:md\:hidden{display:none}.ex\:w-1\/2{x:y}.ex\:gap-y-1\.5{x:y}.ex\:grid-cols-\[auto_1fr\]{x:y}.ex\:flex\!{x:y}.ex\3a -mt-2{x:y}.ex\:group-hover\:x:is(:where(.ex\:group):hover *){x:y}.ex\:\[\&_svg\:not\(\[class\*\=\'size-\'\]\)\]\:size-4 svg:not([class*='a.b']){x:y}}`;
    expect([...collectClassNames(css)]).toEqual([
      'ex:md:hidden',
      'ex:w-1/2',
      'ex:gap-y-1.5',
      'ex:grid-cols-[auto_1fr]',
      'ex:flex!',
      'ex:-mt-2',
      'ex:group-hover:x',
      'ex:group',
      "ex:[&_svg:not([class*='size-'])]:size-4",
    ]);
  });
});

describe('findUnusedClasses', () => {
  const css = String.raw`.ex\:flex{display:flex}@media (min-width:48rem){.ex\:md\:hidden{display:none}}.ex\:bg-muted\/50{x:y}.ex\:data-\[state\=open\]\:block[data-state=open]{x:y}`;
  const unused = (source: string, stylesheets = [css]) =>
    findUnusedClasses(scanClasses(source, 'ex', 'a.tsx').candidates, stylesheets).map(
      (issue) => `${issue.line} ${issue.candidate}`,
    );

  it('reports prefixed classes without a selector', () => {
    expect(
      unused(
        [
          'const a = "ex:flex ex:md:hidden ex:bg-muted/50 ex:data-[state=open]:block";',
          'const b = "ex:flexx ex:md:hiden ex:bg-muted/55";',
        ].join('\n'),
      ),
    ).toEqual(['2 ex:flexx', '2 ex:md:hiden', '2 ex:bg-muted/55']);
  });

  it('looks across all stylesheets', () => {
    expect(unused('"ex:flex ex:grid"', [css, String.raw`.ex\:grid{display:grid}`])).toEqual([]);
  });

  it('skips misplaced prefixes, markers and classes without the prefix in front', () => {
    expect(unused('"sm:ex:flex !ex:flex ex:group ex:peer/item flexx"')).toEqual([]);
  });

  it('reports nothing without stylesheets', () => {
    expect(unused('"ex:flexx"', [])).toEqual([]);
  });
});

describe('formatClassIssues', () => {
  const issue = (overrides: Partial<ClassIssue>): ClassIssue => ({
    file: 'src/a.tsx',
    line: 1,
    candidate: 'ex:shadow-lg',
    rule: 'heavy-shadow',
    message: 'Too heavy.',
    ...overrides,
  });

  it('lists the issues sorted by file and line, with the suggestion', () => {
    const text = formatClassIssues(
      [
        issue({ file: 'src/b.tsx', line: 3 }),
        issue({
          line: 9,
          candidate: 'sm:ex:flex',
          rule: 'misplaced-prefix',
          suggestion: 'ex:sm:flex',
        }),
        issue({ line: 2 }),
      ],
      false,
    );
    expect(text).toBe(
      [
        "3 style issues in the addon's classes (warnings for now; oakestraAddon({ strict: true }) makes them errors, the default in a later release):",
        '  src/a.tsx:2  ex:shadow-lg  [heavy-shadow]',
        '    Too heavy.',
        '  src/a.tsx:9  sm:ex:flex  [misplaced-prefix]',
        '    Too heavy. Try ex:sm:flex.',
        '  src/b.tsx:3  ex:shadow-lg  [heavy-shadow]',
        '    Too heavy.',
        'Silence one on purpose with a comment on the same or the previous line: // oakestra-style-ignore <rule>',
      ].join('\n'),
    );
  });

  it('drops the warning note when strict', () => {
    expect(formatClassIssues([issue({})], true)).toMatch(
      /^1 style issue in the addon's classes:\n/,
    );
  });
});
