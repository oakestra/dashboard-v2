import { describe, expect, it } from 'vitest';

import {
  defaultAddonPort,
  defaultPrefix,
  freePort,
  parseCliArgs,
  resolveOptions,
  titleCase,
  UsageError,
  type WorkspaceState,
} from './options.ts';

const state: WorkspaceState = { addonNames: ['example'], prefixes: ['ex'], ports: [5174] };
const resolve = (dir: string) => `/abs/${dir}`;
const options = (argv: string[], workspace = state) =>
  resolveOptions(parseCliArgs(argv), workspace, resolve);

describe('parseCliArgs', () => {
  it('reads the name and flags', () => {
    expect(
      parseCliArgs(['insights', '--prefix', 'ins', '--port', '5180', '--no-install']),
    ).toMatchObject({ name: 'insights', prefix: 'ins', port: '5180', install: false });
    expect(parseCliArgs(['insights', '--template', 'minimal']).template).toBe('minimal');
  });

  it('rejects unknown flags and extra names', () => {
    expect(() => parseCliArgs(['a', '--bogus'])).toThrow(UsageError);
    expect(() => parseCliArgs(['a', 'b'])).toThrow(/one addon name/);
  });
});

describe('resolveOptions defaults', () => {
  it('derives prefix, label, template and the port of the name', () => {
    expect(options(['my-insights'])).toMatchObject({
      name: 'my-insights',
      prefix: 'myinsights',
      label: 'My Insights',
      template: 'full',
      port: defaultAddonPort('my-insights'),
      explicitPort: false,
      dir: undefined,
    });
  });

  it('writes the port when the derived one is taken or one was given', () => {
    const taken = defaultAddonPort('my-insights');
    expect(options(['my-insights'], { ...state, ports: [taken] })).toMatchObject({
      port: taken + 1,
      explicitPort: true,
    });
    expect(options(['my-insights', '--port', '5180'])).toMatchObject({
      port: 5180,
      explicitPort: true,
    });
  });

  it('rejects an unknown template', () => {
    expect(() => options(['a', '--template', 'huge'])).toThrow(/Unknown template "huge"/);
  });

  it('resolves --dir', () => {
    expect(options(['x', '--dir', 'out']).dir).toBe('/abs/out');
  });

  it('helpers', () => {
    expect(titleCase('a-b2')).toBe('A B2');
    expect(defaultPrefix('a1-b')).toBe('ab');
    // Pinned like in the SDK's vite.test.ts: both implementations must give the same ports.
    expect(defaultAddonPort('insights')).toBe(5880);
    expect(defaultAddonPort('example')).toBe(5969);
    expect(freePort('insights', [])).toBe(5880);
    expect(freePort('insights', [5880, 5881])).toBe(5882);
    // Wraps around at the end of the range.
    expect(freePort('example', [5969, ...Array.from({ length: 30 }, (_, i) => 5970 + i)])).toBe(
      5200,
    );
  });
});

describe('resolveOptions validation', () => {
  it.each(['', 'Upper', 'under_score', 'sp ace', '../x'])('rejects the name %j', (name) => {
    expect(() => options(name ? [name] : [])).toThrow(UsageError);
  });

  it('rejects an existing addon', () => {
    expect(() => options(['example'])).toThrow(/already exists/);
  });

  it('rejects bad prefixes and collisions', () => {
    expect(() => options(['a', '--prefix', 'A1'])).toThrow(/Invalid prefix/);
    expect(() => options(['a', '--prefix', 'ex'])).toThrow(/already used/);
    expect(() => options(['ex'], { ...state, addonNames: [] })).toThrow(/already used/);
    expect(() => options(['123'])).toThrow(/--prefix/);
  });

  it('rejects bad or taken ports', () => {
    expect(() => options(['a', '--port', 'abc'])).toThrow(/Invalid port/);
    expect(() => options(['a', '--port', '80'])).toThrow(/Invalid port/);
    expect(() => options(['a', '--port', '5173'])).toThrow(/shell/);
    expect(() => options(['a', '--port', '5174'])).toThrow(/already used/);
  });

  it('rejects labels that would break the generated files', () => {
    expect(() => options(['a', '--label', "it's"])).toThrow(/not allowed/);
    expect(() => options(['a', '--label', '<b>'])).toThrow(/not allowed/);
    expect(() => options(['a', '--label', 'x'.repeat(41)])).toThrow(/longer/);
  });
});
