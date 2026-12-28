import { describe, expect, it } from 'vitest';

import { parseJson } from './parse-json';

function position(text: string) {
  const result = parseJson(text);
  return result.ok ? 'valid' : [result.error.line, result.error.column];
}

describe('parseJson', () => {
  it('returns the value of valid JSON', () => {
    expect(parseJson(' {"a": [1, -2.5e3, true, null, "\\u00e9\\n"]}\n')).toEqual({
      ok: true,
      value: { a: [1, -2500, true, null, 'é\n'] },
    });
    // Not to be mistaken for "nothing".
    expect(parseJson('null')).toEqual({ ok: true, value: null });
  });

  it('says where the text is wrong', () => {
    const cases: [string, [number, number]][] = [
      ['', [1, 1]],
      ['oops', [1, 1]],
      ['{\n  "a": 1,\n  oops\n}', [3, 3]],
      ['{\r\n  "a": 1\r\n  "b": 2\r\n}', [3, 3]],
      ['{ "a": 1, }', [1, 11]],
      ['[1, 2,]', [1, 7]],
      ['{ "a" 1 }', [1, 7]],
      ["{ 'a': 1 }", [1, 3]],
      ['{ "a": 01 }', [1, 9]],
      ['[1}', [1, 3]],
      ['{} {}', [1, 4]],
      ['1, 2', [1, 2]],
      // A string that is not closed is reported at the end of its line.
      ['{\n  "a": "b,\n  "c": 1\n}', [2, 11]],
      ['["a\\x"]', [1, 4]],
      // Text that stops too early, with blank lines behind it.
      ['{\n  "a": [1\n\n\n', [2, 10]],
      ['{ "a": "b', [1, 10]],
    ];
    for (const [text, expected] of cases) expect(position(text), text).toEqual(expected);
  });

  it('never quotes the text', () => {
    const result = parseJson('{ "token": sk-live-SECRET }');
    expect(result).toEqual({
      ok: false,
      error: { message: 'This is not valid JSON (line 1, column 12).', line: 1, column: 12 },
    });
  });

  it('finds a mistake in deep and long text', () => {
    expect(position('['.repeat(100_000))).toEqual([1, 100_001]);
    expect(position(`["${'x'.repeat(1_000_000)}", oops]`)).toEqual([1, 1_000_006]);
  });
});
