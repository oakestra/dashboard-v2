import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

type Rgb = readonly [number, number, number];

const source = readFileSync(join(import.meta.dirname, 'styles.css'), 'utf8');

/** The oklch tokens of every top-level rule for `selector`, as [L, C, H, alpha]. */
function tokensOf(selector: string): Map<string, readonly [number, number, number, number]> {
  const tokens = new Map<string, readonly [number, number, number, number]>();
  for (const [, rule = '', body = ''] of source.matchAll(/^(\S[^{\n]*) \{\n([\s\S]*?)^\}/gm)) {
    if (rule !== selector) continue;
    for (const match of body.matchAll(
      /--([\w-]+): oklch\(([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+)%)?\)/g,
    )) {
      const [, name = '', l, c, h, alpha = '100'] = match;
      tokens.set(name, [Number(l), Number(c), Number(h), Number(alpha) / 100]);
    }
  }
  return tokens;
}

/** Oklch to linear sRGB, clipped to the gamut (https://bottosson.github.io/posts/oklab/). */
function toLinear(lightness: number, chroma: number, hue: number): Rgb {
  const angle = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(angle);
  const b = chroma * Math.sin(angle);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clip = (value: number) => Math.min(1, Math.max(0, value));
  return [
    clip(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clip(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clip(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function contrastIn(theme: 'light' | 'dark') {
  const tokens = tokensOf(theme === 'light' ? ':root' : '.dark');
  const color = (name: string) => {
    const token = tokens.get(name);
    if (!token) throw new Error(`styles.css has no oklch value for --${name} in ${theme}`);
    return token;
  };
  /** The WCAG contrast ratio of a token, at `opacity`, drawn on an opaque surface token. */
  return (name: string, surface: string, opacity = 1) => {
    const [l, c, h, ownAlpha] = color(name);
    const alpha = ownAlpha * opacity;
    const back = toLinear(...(color(surface).slice(0, 3) as unknown as Rgb));
    // Browsers blend in gamma-encoded sRGB.
    const front = toLinear(l, c, h).map((channel, index) =>
      decode(encode(channel) * alpha + encode(back[index]!) * (1 - alpha)),
    ) as unknown as Rgb;
    const [high, low] = [luminance(front), luminance(back)].sort((x, y) => y - x);
    return (high! + 0.05) / (low! + 0.05);
  };
}

const SURFACES = ['background', 'card', 'popover', 'muted'];
const STATUS = ['success', 'warning', 'info', 'destructive'];
const CHART = Array.from({ length: 8 }, (_, index) => `chart-${index + 1}`);

describe.each(['light', 'dark'] as const)('contrast of the %s theme', (theme) => {
  const contrast = contrastIn(theme);
  const pairs = (names: string[], surfaces: string[]) =>
    names.flatMap((name) => surfaces.map((surface) => [name, surface] as const));

  // WCAG 1.4.11 and 2.4.7: what identifies a control, its state or its focus.
  it.each([
    ...pairs(['ring', 'control'], SURFACES),
    ['sidebar-ring', 'sidebar'] as const,
    ...pairs(CHART, ['card']),
  ])('--%s on --%s is at least 3:1', (name, surface) => {
    expect(contrast(name, surface)).toBeGreaterThanOrEqual(3);
  });

  // WCAG 1.4.3: text.
  it.each([
    ...pairs(['foreground', 'muted-foreground', ...STATUS], SURFACES),
    ['primary-fill-foreground', 'primary-fill'] as const,
    ['destructive-foreground', 'destructive'] as const,
  ])('--%s on --%s is at least 4.5:1', (name, surface) => {
    expect(contrast(name, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps every translucent text of the sidebar at 4.5:1', () => {
    const sidebar = readFileSync(join(import.meta.dirname, '../components/sidebar.tsx'), 'utf8');
    const opacities = [...sidebar.matchAll(/text-sidebar-foreground\/(\d+)/g)].map(([, percent]) =>
      Number(percent),
    );
    expect(opacities).not.toHaveLength(0);
    for (const percent of opacities) {
      expect(contrast('sidebar-foreground', 'sidebar', percent / 100)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('shows the thumb of a switch that is off on its track', () => {
    const [thumb, track] = [theme === 'light' ? 'background' : 'foreground', 'control'];
    // The track may be translucent, so its contrast is compared through the card below it.
    const onCard = (name: string) => contrast(name, 'card');
    const ratio = theme === 'light' ? onCard(track) / onCard(thumb) : onCard(thumb) / onCard(track);
    expect(ratio).toBeGreaterThanOrEqual(3);
  });
});
