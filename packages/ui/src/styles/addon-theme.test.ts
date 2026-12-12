import tailwindTheme from 'tailwindcss/theme.css?raw';
import { describe, expect, it } from 'vitest';

import addonTheme from './addon-theme.css?raw';

/** `--name: value;` declarations of a stylesheet, values with their whitespace collapsed. */
function declarations(css: string): Map<string, string> {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return new Map(
    [...withoutComments.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
      match[1]!,
      match[2]!.replace(/\s+/g, ' ').trim(),
    ]),
  );
}

const ours = declarations(addonTheme);
const tailwind = declarations(tailwindTheme);

describe('addon-theme.css', () => {
  it('is read as text', () => {
    // Guards the comparisons below, which would pass on two empty files.
    expect(ours.size).toBeGreaterThan(50);
    expect(tailwind.size).toBeGreaterThan(ours.size);
  });

  it("copies Tailwind's values unchanged", () => {
    const differing = [...ours]
      .filter(([name, value]) => tailwind.get(name) !== value)
      .map(([name, value]) => `${name}: ours ${value}, Tailwind ${tailwind.get(name)}`);
    expect(differing).toEqual([]);
  });

  it('leaves out the palette, shadows above xs and text above 2xl', () => {
    const forbidden = [...ours.keys()].filter(
      (name) =>
        name.startsWith('--color-') ||
        /^--(?:inset-|drop-|text-)?shadow-(?!2?xs$)/.test(name) ||
        /^--text-(?:[3-9]xl)(?:--|$)/.test(name),
    );
    expect(forbidden).toEqual([]);
  });

  it('keeps every layout scale of the default theme', () => {
    const layoutNamespaces = /^--(?:spacing|breakpoint|container|radius|leading|tracking)(?:-|$)/;
    const missing = [...tailwind.keys()].filter(
      (name) => layoutNamespaces.test(name) && !ours.has(name),
    );
    // `--radius` itself is Tailwind's deprecated `rounded` default; theme.css maps the steps onto
    // the shell's --radius instead.
    expect(missing).toEqual(['--radius']);
  });
});
