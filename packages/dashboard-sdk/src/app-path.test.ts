import { describe, expect, it } from 'vitest';

import { assertAppPath, parseAppPath } from './app-path';

describe('parseAppPath', () => {
  it.each([
    ['/', '/'],
    ['/profile?tab=x#email', '/profile?tab=x#email'],
    ['/a/../profile', '/profile'],
    ['/addons/x/a%20b?y=1#z', '/addons/x/a%20b?y=1#z'],
  ])('accepts %j', (value, expected) => {
    expect(parseAppPath(value)).toBe(expected);
  });

  it.each([
    '',
    'profile',
    './profile',
    'javascript:alert(1)',
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/..//evil.example',
    '/.//evil.example',
  ])('rejects %j', (value) => {
    expect(parseAppPath(value)).toBeNull();
  });
});

describe('assertAppPath', () => {
  it('names the path it refuses', () => {
    expect(() => assertAppPath('jobs')).toThrow(/absolute path.*"jobs"/);
    expect(() => assertAppPath('//evil.example')).toThrow(/absolute path/);
    expect(() => assertAppPath('/jobs')).not.toThrow();
  });
});
