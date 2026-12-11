import { RuleTester } from 'eslint';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { afterAll, describe, it } from 'vitest';

import { classRules } from './class-rules.js';
import noDirectStorage from './no-direct-storage.js';
import noInlineColor from './no-inline-color.js';
import noRawFetch from './no-raw-fetch.js';
import noRawHeading from './no-raw-heading.js';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
    globals: { ...globals.browser },
  },
  settings: { oakestra: { prefix: 'ex' } },
});

/** Unconfigured globals resolve differently (scope `through`), so both setups are tested. */
const bare = new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
});

const tsx = (code) => ({ code, filename: 'src/Page.tsx' });

tester.run('no-raw-fetch', noRawFetch, {
  valid: [
    tsx("const client = useAddonClient(); void client.get('/runs');"),
    tsx("import { fetch } from './mock'; void fetch('/x');"),
    tsx("function load(fetch: (url: string) => void) { fetch('/x'); }"),
    tsx('let request: XMLHttpRequest | undefined;'),
    tsx('const options = { fetch: true }; void options.fetch;'),
  ],
  invalid: [
    tsx("void fetch('/api/runs');"),
    tsx("void window.fetch('/api/runs');"),
    tsx("void globalThis['fetch']('/api/runs');"),
    tsx('const request = new XMLHttpRequest();'),
    tsx('const load = fetch;'),
  ].map((test) => ({ ...test, errors: [{ messageId: 'raw' }] })),
});

bare.run('no-raw-fetch without configured globals', noRawFetch, {
  valid: [tsx("const fetch = () => 1; fetch('/x');")],
  invalid: [{ ...tsx("void fetch('/x');"), errors: [{ messageId: 'raw' }] }],
});

tester.run('no-direct-storage', noDirectStorage, {
  valid: [
    tsx("const [view, setView] = usePreference('view', 'list');"),
    tsx("const localStorage = new Map(); localStorage.get('x');"),
    tsx('const store = { sessionStorage: 1 }; void store.sessionStorage;'),
  ],
  invalid: [
    tsx("localStorage.setItem('x', '1');"),
    tsx("window.sessionStorage.getItem('x');"),
    tsx('const store = globalThis.localStorage; store.clear();'),
  ].map((test) => ({ ...test, errors: [{ messageId: 'direct' }] })),
});

tester.run('no-raw-heading', noRawHeading, {
  valid: [
    tsx('const a = <Page title="Runs"><h2>Recent</h2></Page>;'),
    tsx('const a = <PageHeader title="Runs" />;'),
  ],
  invalid: [
    { ...tsx('const a = <h1 className="ex:text-2xl">Runs</h1>;'), errors: [{ messageId: 'h1' }] },
  ],
});

tester.run('no-inline-color', noInlineColor, {
  valid: [
    tsx("const a = <div style={{ color: 'var(--muted-foreground)' }} />;"),
    tsx("const a = <div style={{ borderColor: 'currentColor', background: 'transparent' }} />;"),
    tsx('const a = <path stroke={seriesColor(0)} fill="none" />;'),
    tsx("const config = { cpu: { label: 'CPU', color: 'var(--chart-1)' } };"),
    tsx('const a = <a href="#add">Add</a>;'),
    tsx("const issue = 'see #123 for details';"),
    tsx('const a = <div className="ex:bg-[#fff]" />;'),
    tsx("const a = <div style={{ color: 'oklch(from var(--primary) l c h / 0.5)' }} />;"),
    tsx("const label = 'Red alert';"),
    tsx("import red from './red.css';"),
    tsx("const tone = { warning: 'warning' };"),
  ],
  invalid: [
    tsx("const a = <div style={{ color: '#3b82f6' }} />;"),
    tsx("const a = <div style={{ backgroundColor: 'red' }} />;"),
    tsx("const a = <div style={{ border: '1px solid #ccc' }} />;"),
    tsx("const a = <div style={{ boxShadow: '0 0 4px rgba(0, 0, 0, 0.2)' }} />;"),
    tsx('const a = <path stroke="#8884d8" />;'),
    tsx("const a = <path fill={active ? 'tomato' : 'var(--chart-2)'} />;"),
    tsx("const config = { cpu: { label: 'CPU', color: 'hsl(210 50% 40%)' } };"),
    tsx("const palette = ['#ff0000', 'var(--chart-1)'];"),
    tsx('const accent = `oklch(0.7 0.1 200)`;'),
  ].map((test) => ({ ...test, errors: [{ messageId: 'literal' }] })),
});

const classTests = {
  'misplaced-prefix': ['const a = <div className="sm:ex:flex" />;', 'ex:sm:flex'],
  important: ['const a = <div className="ex:flex!" />;', 'ex:flex'],
  'arbitrary-color': ['const a = <div className="ex:bg-[#fff]" />;', undefined],
  'arbitrary-font-size': ['const a = <div className="ex:text-[13px]" />;', 'ex:text-sm'],
  'default-palette': ['const a = cn("ex:p-2", ok && "ex:bg-red-500");', 'ex:bg-destructive'],
  gradient: ['const a = <div className="ex:bg-linear-to-r" />;', undefined],
  'heavy-shadow': ['const a = <div className={`ex:p-2 ex:shadow-lg`} />;', 'ex:shadow-xs'],
};

for (const [name, [code, suggestion]] of Object.entries(classTests)) {
  tester.run(name, classRules[name], {
    valid: [
      tsx('const a = <div className="ex:flex ex:md:hidden ex:bg-muted ex:shadow-xs" />;'),
      // Classes without the addon prefix are not the addon's; the build check finds stray ones.
      tsx('const a = <div className="sm:flex bg-red-500 shadow-lg" />;'),
      tsx(`// oakestra-style-ignore ${name}\n${code}`),
      tsx(`// oakestra-style-ignore\n${code}`),
    ],
    invalid: [
      {
        ...tsx(code),
        errors: [
          suggestion === undefined
            ? { messageId: 'issue', line: 1 }
            : { message: new RegExp(` Try ${suggestion}\\.$`), line: 1 },
        ],
      },
      // Another rule named in the comment leaves this one on.
      {
        ...tsx(
          `// oakestra-style-ignore ${name === 'gradient' ? 'important' : 'gradient'}\n${code}`,
        ),
        errors: [{ messageId: 'issue', line: 2 }],
      },
    ],
  });
}

bare.run('class rules without a prefix', classRules['misplaced-prefix'], {
  valid: [],
  invalid: [
    { ...tsx('const a = <div className="ex:flex" />;'), errors: [{ messageId: 'noPrefix' }] },
  ],
});

bare.run('only misplaced-prefix asks for the prefix', classRules['default-palette'], {
  valid: [tsx('const a = <div className="ex:bg-red-500" />;')],
  invalid: [],
});
