/**
 * Finds class selectors in an addon stylesheet that do not carry the addon's Tailwind prefix.
 *
 * The addon stylesheet loads after the shell's, in the same cascade layer, so an unprefixed
 * utility in it (`.hidden`, `.md\:flex`) beats the shell's own classes on shell markup and can
 * hide the sidebar. Without a prefix Tailwind also generates classes for class-like words in
 * comments, so this happens easily and silently. Loaded by Node from vite.config.ts: no
 * browser-only imports, `.ts` extensions on relative imports.
 */

/** What Tailwind v4 accepts in `prefix(...)`. */
const TAILWIND_PREFIX = /^[a-z]+$/;

export function assertValidPrefix(prefix: unknown): asserts prefix is string {
  if (typeof prefix !== 'string' || !TAILWIND_PREFIX.test(prefix)) {
    throw new Error(
      `oakestraAddon(): prefix ${JSON.stringify(prefix)} is not a valid Tailwind prefix. Use ` +
        `lowercase letters a-z only, the same value as prefix(...) on the @oakestra/ui/addon-theme.css ` +
        `import in addon.css, for example prefix: 'ex' with prefix(ex).`,
    );
  }
}

/**
 * Selectors of all style rules, nested ones included, split at top-level commas. Comments are
 * dropped (Tailwind's license banner contains `tailwindcss.com`), at-rule preludes are skipped
 * (`@media (min-width:40rem)`), declarations are never looked at. Works on minified and
 * unminified CSS; it is a tokenizer for strings, escapes and blocks, not a full CSS parser, which
 * is enough for the rule boundaries that matter here.
 */
export function collectSelectors(css: string): string[] {
  const selectors: string[] = [];
  let prelude = '';
  for (let i = 0; i < css.length; i++) {
    const char = css[i]!;
    if (char === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 1;
      continue;
    }
    if (char === '"' || char === "'") {
      let end = i + 1;
      while (end < css.length && css[end] !== char) end += css[end] === '\\' ? 2 : 1;
      prelude += css.slice(i, end + 1);
      i = end;
      continue;
    }
    if (char === '\\') {
      prelude += css.slice(i, i + 2);
      i++;
      continue;
    }
    if (char === '{') {
      const text = prelude.trim();
      if (text !== '' && !text.startsWith('@')) selectors.push(...splitSelectorList(text));
      prelude = '';
      continue;
    }
    // A declaration ends with `;`, a block with `}`; neither belongs to the next prelude.
    if (char === ';' || char === '}') {
      prelude = '';
      continue;
    }
    prelude += char;
  }
  return selectors;
}

function splitSelectorList(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const char = list[i];
    if (char === '\\') i++;
    else if (char === '"' || char === "'") {
      let end = i + 1;
      while (end < list.length && list[end] !== char) end += list[end] === '\\' ? 2 : 1;
      i = end;
    } else if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (char === ',' && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts.filter((part) => part !== '');
}

/** Quoted attribute values (`[href$=".pdf"]`) are no class selectors. */
const withoutStrings = (selector: string) =>
  selector.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');

/**
 * A class selector is a `.` that does not belong to a name or an escape (`.ex\:w-1\.5`). It must
 * be followed by the prefix and Tailwind's `\:` (`\3a ` is the same character in hex). The bare
 * `.dark` is allowed: it is the shell's theme class that the `dark:` variant refers to
 * (`.ex\:dark\:x:is(.dark *)`), while `.dark\:hidden` is an unprefixed class. The same rule as
 * the e2e test in e2e/tests/addon-runtime.spec.ts, which checks the stylesheet the browser parsed.
 */
const unprefixedClass = (prefix: string) =>
  new RegExp(String.raw`(?:^|[^\w\\-])\.(?!${prefix}(?:\\:|\\3[aA]))(?!dark(?![\w\\-]))`);

const prefixedClass = (prefix: string) =>
  new RegExp(String.raw`(?:^|[^\w\\-])\.${prefix}(?:\\:|\\3[aA])`);

/** Class names of a selector, escapes kept as written. Only used to word the messages. */
const classNames = (selector: string) =>
  [...withoutStrings(selector).matchAll(/(?:^|[^\w\\-])\.((?:[^\s.#:[\]()>+~,*\\]|\\.)*)/g)].map(
    (match) => match[1]!,
  );

export interface PrefixCheckResult {
  /** Selectors with at least one class that lacks the prefix, in order, without duplicates. */
  unprefixed: string[];
  /** Number of selectors with a prefixed class and no unprefixed one. */
  prefixed: number;
}

export function checkClassPrefix(css: string, prefix: string): PrefixCheckResult {
  const isUnprefixed = unprefixedClass(prefix);
  const isPrefixed = prefixedClass(prefix);
  const unprefixed = new Set<string>();
  let prefixed = 0;
  for (const selector of collectSelectors(css)) {
    const text = withoutStrings(selector);
    if (isUnprefixed.test(text)) unprefixed.add(selector);
    else if (isPrefixed.test(text)) prefixed++;
  }
  return { unprefixed: [...unprefixed], prefixed };
}

const LISTED_SELECTORS = 20;

/**
 * The message for one stylesheet, or undefined when it is fine. When no class has the prefix,
 * listing hundreds of selectors would hide the actual mistake: a prefix in addon.css that differs
 * from the configured one, or none at all.
 */
export function describePrefixProblem(
  file: string,
  prefix: string,
  result: PrefixCheckResult,
): string | undefined {
  const { unprefixed, prefixed } = result;
  if (unprefixed.length === 0) return undefined;

  const examples = (count: number) => unprefixed.slice(0, count).join(', ');
  if (prefixed === 0) {
    const otherPrefixes = new Set(
      unprefixed
        .flatMap(classNames)
        .filter((name) => name !== 'dark')
        .map((name) => /^([a-z]+)\\(?::|3[aA])/.exec(name)?.[1]),
    );
    const [other] = otherPrefixes;
    // `dark` is the `dark:` variant of an addon without any prefix, not a prefix of its own.
    if (otherPrefixes.size === 1 && other !== undefined && other !== 'dark') {
      return (
        `${file}: no class selector carries the configured prefix "${prefix}:", all of them ` +
        `start with "${other}:" (for example ${examples(3)}). addon.css probably imports ` +
        `@oakestra/ui/addon-theme.css with prefix(${other}). Use the same prefix in both places: ` +
        `prefix: '${other}' in oakestraAddon() in vite.config.ts, or prefix(${prefix}) in ` +
        `addon.css together with "${prefix}:" on every class.`
      );
    }
    return (
      `${file}: no class selector carries the prefix "${prefix}:" (${unprefixed.length} ` +
      `without it, for example ${examples(5)}). Check that addon.css imports the addon theme ` +
      `with the prefix, @import '@oakestra/ui/addon-theme.css' layer(theme) prefix(${prefix});, and ` +
      `that every class in your code starts with "${prefix}:". Without the prefix Tailwind ` +
      `generates plain utilities, also for class-like words in comments, and they override the ` +
      `shell's own classes.`
    );
  }

  const listed = unprefixed.slice(0, LISTED_SELECTORS).map((selector) => `  ${selector}`);
  if (unprefixed.length > LISTED_SELECTORS) {
    listed.push(`  ... and ${unprefixed.length - LISTED_SELECTORS} more`);
  }
  return [
    `${file}: ${unprefixed.length} class selector${unprefixed.length === 1 ? '' : 's'} without ` +
      `the addon prefix "${prefix}:":`,
    ...listed,
    `The addon stylesheet loads after the shell's in the same cascade layer, so these rules ` +
      `also apply to the shell's markup and can override its classes, for example hide the ` +
      `sidebar. Tailwind prefixes the utilities of your code; these come from CSS written by ` +
      `hand or imported. Define custom classes with @utility in addon.css (used as ` +
      `"${prefix}:<name>", Tailwind prefixes them too), and do not import stylesheets with ` +
      `global class names.`,
  ].join('\n');
}

/*
 * Checks of the classes an addon writes in its source. The CSS check above only sees what
 * Tailwind generated; a class Tailwind could not read generates nothing and leaves no trace in
 * the stylesheet, so a misplaced prefix (`sm:ex:flex`) silently drops a layout rule. The source
 * scan finds those and the classes that make an addon look unlike the dashboard.
 */

export type ClassRule =
  | 'misplaced-prefix'
  | 'important'
  | 'arbitrary-color'
  | 'arbitrary-font-size'
  | 'default-palette'
  | 'gradient'
  | 'heavy-shadow'
  | 'unused-class';

export const CLASS_RULES: readonly ClassRule[] = [
  'misplaced-prefix',
  'important',
  'arbitrary-color',
  'arbitrary-font-size',
  'default-palette',
  'gradient',
  'heavy-shadow',
  'unused-class',
];

export interface ClassIssue {
  /** Path relative to the addon root, as in the build output. */
  file: string;
  /** 1-based. */
  line: number;
  candidate: string;
  rule: ClassRule;
  /** Why it matters, one sentence. */
  message: string;
  /** A replacement for the candidate, when there is an obvious one. */
  suggestion?: string;
}

/** A class with the prefix in first place, kept for the `unused-class` check after the build. */
export interface ClassCandidate {
  file: string;
  line: number;
  candidate: string;
  /** Rules silenced by an `oakestra-style-ignore` comment for this line. */
  ignored: readonly ClassRule[];
}

const IGNORE_DIRECTIVE = 'oakestra-style-ignore';

interface StringPiece {
  /** The literal's content; template interpolations are replaced by NUL of the same length. */
  text: string;
  /** Offset of `text` in the source. */
  start: number;
}

interface IgnoreRange {
  from: number;
  to: number;
  rules: readonly ClassRule[];
}

/**
 * Collects the contents of string and template literals and the ignore comments. A tokenizer for
 * quotes, comments and template nesting, not a parser: regex literals and JSX text are read as
 * code. A quote in JSX text (`don't`) opens no string because '...' and "..." end at the line
 * end, so it costs at most the classes on the rest of that line.
 */
function scanLiterals(source: string, lineOf: (offset: number) => number) {
  const strings: StringPiece[] = [];
  const ignores: IgnoreRange[] = [];
  const templates: { start: number; holes: [number, number][]; depth: number; hole: number }[] = [];
  let inTemplateText = false;

  const comment = (start: number, end: number) => {
    const text = source.slice(start, end);
    const at = text.indexOf(IGNORE_DIRECTIVE);
    if (at === -1) return;
    const named = text
      .slice(at + IGNORE_DIRECTIVE.length)
      .split(/[^a-z-]+/)
      .filter((word): word is ClassRule => (CLASS_RULES as readonly string[]).includes(word));
    ignores.push({
      from: lineOf(start),
      // The comment covers its own lines and the line after it.
      to: lineOf(end) + 1,
      rules: named.length > 0 ? named : CLASS_RULES,
    });
  };

  let i = 0;
  while (i < source.length) {
    const char = source[i]!;
    if (inTemplateText) {
      const template = templates.at(-1)!;
      if (char === '\\') i += 2;
      else if (char === '`') {
        templates.pop();
        inTemplateText = false;
        let text = source.slice(template.start, i);
        for (const [from, to] of template.holes) {
          const a = from - template.start;
          const b = to - template.start;
          text = text.slice(0, a) + '\0'.repeat(b - a) + text.slice(b);
        }
        strings.push({ text, start: template.start });
        i++;
      } else if (char === '$' && source[i + 1] === '{') {
        template.hole = i;
        template.depth = 0;
        inTemplateText = false;
        i += 2;
      } else i++;
      continue;
    }

    if (char === '/' && source[i + 1] === '/') {
      const end = source.indexOf('\n', i);
      const stop = end === -1 ? source.length : end;
      comment(i, stop);
      i = stop;
    } else if (char === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      const stop = end === -1 ? source.length : end + 2;
      comment(i, stop);
      i = stop;
    } else if (char === '"' || char === "'") {
      let end = i + 1;
      while (end < source.length && source[end] !== char && source[end] !== '\n') {
        end += source[end] === '\\' ? 2 : 1;
      }
      if (source[end] === char) {
        if (!isModuleSpecifier(source, i))
          strings.push({ text: source.slice(i + 1, end), start: i + 1 });
        i = end + 1;
      } else i++;
    } else if (char === '`') {
      templates.push({ start: i + 1, holes: [], depth: 0, hole: -1 });
      inTemplateText = true;
      i++;
    } else if (templates.length > 0 && (char === '{' || char === '}')) {
      const template = templates.at(-1)!;
      if (char === '{') template.depth++;
      else if (template.depth > 0) template.depth--;
      else {
        template.holes.push([template.hole, i + 1]);
        inTemplateText = true;
      }
      i++;
    } else i++;
  }
  return { strings, ignores };
}

/** `from 'x'`, `import 'x'`, `import('x')`, `require('x')`: names of modules, never classes. */
const isModuleSpecifier = (source: string, quote: number) =>
  /(?:\bfrom|\bimport|\bimport\s*\(|\brequire\s*\()\s*$/.test(
    source.slice(Math.max(0, quote - 24), quote),
  );

function lineIndex(source: string) {
  const starts = [0];
  for (let i = 0; i < source.length; i++) if (source[i] === '\n') starts.push(i + 1);
  return (offset: number) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid]! <= offset) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };
}

/**
 * Splits a class at the `:` between variants, never inside brackets or parentheses
 * (`ex:bg-[color:red]`). Undefined when it cannot be a Tailwind class: unbalanced brackets, an
 * empty segment, uppercase letters or punctuation outside brackets. That keeps prose, URLs and
 * keys like `Note: ex: x` out.
 */
function splitClass(token: string): string[] | undefined {
  if (token.length > 300 || token.includes('//')) return undefined;
  const segments: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i++) {
    const char = token[i]!;
    if (char === '[' || char === '(') depth++;
    else if (char === ']' || char === ')') {
      if (--depth < 0) return undefined;
    } else if (depth === 0) {
      if (char === ':') {
        segments.push(token.slice(start, i));
        start = i + 1;
      } else if (!/[a-z0-9_\-./@!*%&]/.test(char)) return undefined;
    }
  }
  if (depth !== 0) return undefined;
  segments.push(token.slice(start));
  if (segments.some((segment) => segment === '')) return undefined;
  const utility = segments.at(-1)!;
  // A utility starts with a letter (or `-`, `!`, `[`, `@`) and ends like a value, so `ex:8080`
  // and `ex:flex.` (end of a sentence) are no classes.
  if (!/^[!-]?[a-z[@]/.test(utility) || !/[a-z0-9\])%!]$/.test(utility)) return undefined;
  if (!segments.slice(0, -1).every((variant) => /^[a-z0-9@*[!-]/.test(variant))) return undefined;
  return segments;
}

/** Splits `bg-red-500/50` into the base and the opacity modifier, outside brackets. */
function withoutModifier(utility: string) {
  let depth = 0;
  for (let i = 0; i < utility.length; i++) {
    const char = utility[i];
    if (char === '[' || char === '(') depth++;
    else if (char === ']' || char === ')') depth--;
    else if (char === '/' && depth === 0) return utility.slice(0, i);
  }
  return utility;
}

const COLOR_ROOTS =
  'bg|text|border(?:-[xytrblse])?|outline|ring-offset|ring|inset-ring|inset-shadow|' +
  'drop-shadow|text-shadow|shadow|divide|accent|caret|fill|stroke|decoration|placeholder|' +
  'from|via|to';

const PALETTE =
  'slate|gray|zinc|neutral|stone|taupe|mauve|mist|olive|red|orange|amber|yellow|lime|green|' +
  'emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';

const ARBITRARY_COLOR_UTILITY = new RegExp(`^(${COLOR_ROOTS})-\\[(.*)\\]$`);
const PALETTE_UTILITY = new RegExp(`^(${COLOR_ROOTS})-(${PALETTE})-(50|[1-9]00|950)$`);
const LITERAL_COLOR =
  /(?:^|[\s_,(:])#[0-9a-fA-F]{3,8}(?![\w-])|(?<![a-zA-Z0-9-])(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(/;
const RELATIVE_TO_TOKEN =
  /(?<![a-z-])(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(from[_\s]+var\(/g;
const LENGTH =
  /^-?(?:\d+\.?\d*|\.\d+)(?:px|r?em|pt|pc|cm|mm|in|ch|ex|r?lh|vw|vh|vmin|vmax|[dsl]vh|cq[whib]|cqmin|cqmax|%)$/;
const GRADIENT = /^(?:bg-gradient-to-|bg-linear-|bg-radial|bg-conic|from-|via-|to-)/;
// `sm` too: addon-theme.css stops at `xs`, the most a panel gets in the dashboard.
const HEAVY_SHADOW = /^((?:drop-)?shadow)-(?:sm|md|lg|xl|2xl)$/;

/** The theme token closest to a default-palette hue, for the suggestion. */
function semanticColor(root: string, hue: string) {
  if (/^(?:red|rose)$/.test(hue)) return 'destructive';
  if (/^(?:orange|amber|yellow)$/.test(hue)) return 'warning';
  if (/^(?:green|emerald|lime)$/.test(hue)) return 'success';
  if (/^(?:blue|sky|cyan|indigo)$/.test(hue)) return 'info';
  if (/^(?:slate|gray|zinc|neutral|stone|taupe|mauve|mist|olive)$/.test(hue)) {
    if (root === 'text') return 'muted-foreground';
    if (root.startsWith('border') || root === 'divide' || root === 'outline') return 'border';
    return 'muted';
  }
  return 'chart-1';
}

/** The text size of the scale nearest to an arbitrary one, for the suggestion. */
function nearestTextSize(value: string) {
  const match = /^(\d*\.?\d+)(px|rem|em)$/.exec(value);
  if (match === null) return undefined;
  const px = Number(match[1]) * (match[2] === 'px' ? 1 : 16);
  if (px <= 12.5) return 'text-xs';
  if (px <= 15) return 'text-sm';
  if (px <= 17) return 'text-base';
  return 'text-lg';
}

const MESSAGES: Record<ClassRule, string> = {
  'misplaced-prefix':
    'Tailwind only reads the prefix as the first segment, so this class generates no CSS and its ' +
    'style is silently missing.',
  important:
    '!important overrides the shell and the shared components in ways nobody can override back; ' +
    'fix the specificity or the component props instead.',
  'arbitrary-color':
    'A literal color ignores the dark theme and the dashboard palette; use a theme token ' +
    '(bg-muted, text-muted-foreground, bg-[var(--chart-1)]).',
  'arbitrary-font-size':
    'Arbitrary font sizes break the dashboard type scale; use text-xs, text-sm, text-base or text-lg.',
  'default-palette':
    "Tailwind's default palette is not the dashboard's and ignores the dark theme; use a semantic " +
    'token (success, warning, destructive, info, muted, chart-1 to chart-8).',
  gradient: 'The dashboard uses flat surfaces only; use a solid token such as bg-muted or bg-card.',
  'heavy-shadow':
    'Cards and panels in the dashboard get at most shadow-xs, heavier shadows make the addon stand out.',
  'unused-class':
    'Tailwind generated no CSS for this class: a typo, a utility or variant Tailwind v4 does not ' +
    'have, or a value it cannot read.',
};

/**
 * Scans addon source text for class lists in string and template literals. Returns the issues of
 * the source rules and every class with the prefix in first place, for `findUnusedClasses`.
 * Only classes that carry the prefix somewhere are looked at: anything else is prose, a key or a
 * URL, and the CSS check catches unprefixed utilities that Tailwind did generate.
 */
export function scanClasses(
  source: string,
  prefix: string,
  file: string,
): { issues: ClassIssue[]; candidates: ClassCandidate[] } {
  const lineOf = lineIndex(source);
  const { strings, ignores } = scanLiterals(source, lineOf);
  const issues: ClassIssue[] = [];
  const candidates: ClassCandidate[] = [];
  const seen = new Set<string>();

  for (const piece of strings) {
    for (const match of piece.text.matchAll(/\S+/g)) {
      let token = match[0];
      if (token.includes('\0')) continue;
      const leadingBang = token.startsWith('!');
      if (leadingBang) token = token.slice(1);
      const segments = splitClass(token);
      if (segments === undefined) continue;
      const at = segments.indexOf(prefix);
      if (at === -1 || at === segments.length - 1) continue;

      const candidate = match[0];
      const line = lineOf(piece.start + match.index);
      const key = `${line}\0${candidate}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const ignored = ignores
        .filter((range) => range.from <= line && line <= range.to)
        .flatMap((range) => range.rules);

      const report = (rule: ClassRule, suggestion?: string) => {
        if (ignored.includes(rule)) return;
        issues.push({ file, line, candidate, rule, message: MESSAGES[rule], suggestion });
      };

      const variants = segments.slice(0, -1).filter((_, index) => index !== at);
      const utility = segments.at(-1)!;
      const withPrefix = (value: string) => [prefix, ...variants, value].join(':');

      // `!ex:flex` has `!ex` as its first segment, so Tailwind does not read it either; the
      // `important` report below covers it.
      if (at > 0) report('misplaced-prefix', withPrefix(leadingBang ? `${utility}!` : utility));
      else if (!leadingBang) candidates.push({ file, line, candidate, ignored });

      const important = leadingBang || utility.startsWith('!') || utility.endsWith('!');
      const bare = utility.replace(/^!/, '').replace(/!$/, '');
      if (important) report('important', withPrefix(bare));
      const base = withoutModifier(bare.replace(/^-/, ''));

      const arbitrary = ARBITRARY_COLOR_UTILITY.exec(base);
      if (arbitrary !== null) {
        const value = arbitrary[2]!;
        const hinted = value.startsWith('color:') && !value.includes('var(--');
        // Relative colors derived from a token (`oklch(from_var(--primary)_...)`) follow the
        // theme like the token itself.
        const literal = LITERAL_COLOR.test(value.replace(RELATIVE_TO_TOKEN, 'var('));
        if (literal || hinted) report('arbitrary-color');
        if (arbitrary[1] === 'text') {
          const size = value.replace(/^length:/, '');
          const isSize =
            !value.includes('var(--') &&
            (LENGTH.test(size) ||
              value.startsWith('length:') ||
              /^(?:clamp|calc|min|max)\(/.test(size));
          if (isSize) {
            const nearest = nearestTextSize(size);
            report('arbitrary-font-size', nearest === undefined ? undefined : withPrefix(nearest));
          }
        }
      }

      const palette = PALETTE_UTILITY.exec(base);
      if (palette !== null) {
        report(
          'default-palette',
          withPrefix(`${palette[1]}-${semanticColor(palette[1]!, palette[2]!)}`),
        );
      }
      if (GRADIENT.test(base)) report('gradient');
      const shadow = HEAVY_SHADOW.exec(base);
      if (shadow !== null) report('heavy-shadow', withPrefix(`${shadow[1]}-xs`));
    }
  }
  return { issues, candidates };
}

/** The source rules only; see `scanClasses`. */
export function findClassIssues(source: string, prefix: string, file: string): ClassIssue[] {
  return scanClasses(source, prefix, file).issues;
}

/**
 * Class names of all selectors, unescaped (`.ex\:md\:hidden` is `ex:md:hidden`, `\3a ` is `:`),
 * including those inside `:is()`/`:where()`, so `ex:group` counts as used when a `group-*`
 * variant refers to it.
 */
export function collectClassNames(css: string): Set<string> {
  const names = new Set<string>();
  for (const selector of collectSelectors(css)) {
    // Not `withoutStrings`: a class can contain an escaped quote
    // (`.ex\:\[\&_svg\:not\(\[class\*\=\'size-\'\]\)\]\:size-4`), only unescaped ones open a string.
    const text = selector;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '\\') {
        i++;
        continue;
      }
      if (char === '"' || char === "'") {
        let end = i + 1;
        while (end < text.length && text[end] !== char) end += text[end] === '\\' ? 2 : 1;
        i = end;
        continue;
      }
      if (char !== '.') continue;
      let name = '';
      let j = i + 1;
      while (j < text.length) {
        const char = text[j]!;
        if (char === '\\') {
          const hex = /^[0-9a-fA-F]{1,6} ?/.exec(text.slice(j + 1, j + 8));
          if (hex !== null) {
            name += String.fromCodePoint(parseInt(hex[0].trim(), 16));
            j += 1 + hex[0].length;
          } else {
            name += text[j + 1] ?? '';
            j += 2;
          }
        } else if (/[\w-]/.test(char) || char.charCodeAt(0) > 0x7f) {
          name += char;
          j++;
        } else break;
      }
      if (name !== '') names.add(name);
      i = j - 1;
    }
  }
  return names;
}

/**
 * `group` and `peer` (also named, `group/item`) never generate CSS of their own; they only show up
 * when a `group-*` or `peer-*` variant refers to them, and a marker nobody refers to is harmless.
 */
const isMarker = (candidate: string) => /:(?:group|peer)(?:\/[\w-]+)?$/.test(candidate);

/**
 * Classes from the source that Tailwind generated nothing for. Compares the class names exactly,
 * so it needs every stylesheet of the build; with none there is nothing to compare and nothing
 * is reported.
 */
export function findUnusedClasses(
  candidates: Iterable<ClassCandidate>,
  stylesheets: readonly string[],
): ClassIssue[] {
  if (stylesheets.length === 0) return [];
  const names = new Set(stylesheets.flatMap((css) => [...collectClassNames(css)]));
  const issues: ClassIssue[] = [];
  for (const { file, line, candidate, ignored } of candidates) {
    if (names.has(candidate) || ignored.includes('unused-class') || isMarker(candidate)) continue;
    issues.push({ file, line, candidate, rule: 'unused-class', message: MESSAGES['unused-class'] });
  }
  return issues;
}

/** One report for all issues, sorted by file and line. */
export function formatClassIssues(issues: readonly ClassIssue[], strict: boolean): string {
  const sorted = [...issues].sort(
    (a, b) =>
      a.file.localeCompare(b.file) ||
      a.line - b.line ||
      a.candidate.localeCompare(b.candidate) ||
      a.rule.localeCompare(b.rule),
  );
  const count = `${sorted.length} style issue${sorted.length === 1 ? '' : 's'} in the addon's classes`;
  const header = strict
    ? `${count}:`
    : `${count} (warnings for now; oakestraAddon({ strict: true }) makes them errors, the ` +
      `default in the next release):`;
  const lines = sorted.map(
    ({ file, line, candidate, rule, message, suggestion }) =>
      `  ${file}:${line}  ${candidate}  [${rule}]\n    ${message}` +
      (suggestion === undefined ? '' : ` Try ${suggestion}.`),
  );
  return [
    header,
    ...lines,
    `Silence one on purpose with a comment on the same or the previous line: ` +
      `// ${IGNORE_DIRECTIVE} <rule>`,
  ].join('\n');
}
