interface JsonParseError {
  /** Ready to show: "This is not valid JSON (line 3, column 7)." It never quotes the text. */
  message: string;
  /** Counted from 1, like an editor does. */
  line: number;
  column: number;
}

type JsonParseResult = { ok: true; value: unknown } | { ok: false; error: JsonParseError };

const LITERAL = /true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
const ESCAPE = /\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/y;

function matchEnd(pattern: RegExp, text: string, at: number): number {
  pattern.lastIndex = at;
  return pattern.test(text) ? pattern.lastIndex : -1;
}

type Expected = 'value' | 'first-value' | 'key' | 'first-key' | 'colon' | 'next';

/** Index of the first character that cannot be part of a JSON document. */
function findErrorOffset(text: string): number {
  const isSpace = (char: string | undefined) =>
    char === ' ' || char === '\n' || char === '\r' || char === '\t';
  // Text that just stops is reported where it stops, not after the blank lines behind it.
  let end = text.length;
  while (end > 0 && isSpace(text[end - 1])) end -= 1;

  const open: ('{' | '[')[] = [];
  // Cast, or TypeScript narrows it to the initial value and rejects comparisons in the loop.
  let expected = 'value' as Expected;
  let at = 0;
  while (at < end) {
    const char = text[at];
    const parent = open.at(-1);
    if (isSpace(char)) {
      at += 1;
    } else if (expected === 'colon') {
      if (char !== ':') return at;
      expected = 'value';
      at += 1;
    } else if (
      (char === '}' && parent === '{' && (expected === 'next' || expected === 'first-key')) ||
      (char === ']' && parent === '[' && (expected === 'next' || expected === 'first-value'))
    ) {
      open.pop();
      expected = 'next';
      at += 1;
    } else if (expected === 'next') {
      if (char !== ',' || !parent) return at;
      expected = parent === '{' ? 'key' : 'value';
      at += 1;
    } else if (char === '"') {
      at += 1;
      while (text[at] !== '"') {
        // A string ends on its line. This also covers the end of the text.
        if (at >= end || text[at]! < ' ') return at;
        const next = text[at] === '\\' ? matchEnd(ESCAPE, text, at) : at + 1;
        if (next < 0) return at;
        at = next;
      }
      at += 1;
      expected = expected === 'key' || expected === 'first-key' ? 'colon' : 'next';
    } else if (expected === 'key' || expected === 'first-key') {
      return at;
    } else if (char === '{' || char === '[') {
      open.push(char);
      expected = char === '{' ? 'first-key' : 'first-value';
      at += 1;
    } else {
      const next = matchEnd(LITERAL, text, at);
      if (next < 0) return at;
      at = next;
      expected = 'next';
    }
  }
  return end;
}

/**
 * `JSON.parse` for text a person typed or pasted: returns the value, or where the text is wrong.
 * The engine's own message is not used. It quotes the start of the input, where a pasted token may
 * be, and whether it names a position depends on the browser and the mistake.
 */
function parseJson(text: string): JsonParseResult {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    const lines = text.slice(0, findErrorOffset(text)).split(/\r\n|\r|\n/);
    const line = lines.length;
    const column = lines[line - 1]!.length + 1;
    return {
      ok: false,
      error: { message: `This is not valid JSON (line ${line}, column ${column}).`, line, column },
    };
  }
}

export { parseJson };
export type { JsonParseError, JsonParseResult };
