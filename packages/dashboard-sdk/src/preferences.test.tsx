import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { createMemoryPreferenceStore, preferenceKey, usePreference } from './preferences';
import { createTestHost, TestHostProvider } from './testing';

function setup(options: { addonId?: string; initial?: Record<string, string> } = {}) {
  const store = createMemoryPreferenceStore(options.initial);
  const testHost = createTestHost({
    user: { username: 'alice', roles: [] },
    addon: { addonId: options.addonId ?? 'carbon' },
    preferences: store,
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestHostProvider testHost={testHost}>{children}</TestHostProvider>
  );
  return { store, wrapper };
}

describe('usePreference', () => {
  it('stores per user and addon, and shares the value between components', () => {
    const { store, wrapper } = setup();
    const { result } = renderHook(
      () => ({ a: usePreference('view', 'list'), b: usePreference('view', 'list') }),
      { wrapper },
    );
    expect(result.current.a[0]).toBe('list');
    act(() => result.current.a[1]('grid'));
    expect(result.current.b[0]).toBe('grid');
    expect(store.get(preferenceKey('alice', 'carbon', 'view'))).toBe('"grid"');
    expect(store.get(preferenceKey('alice', 'flops', 'view'))).toBeNull();

    act(() => result.current.b[2]());
    expect(result.current.a[0]).toBe('list');
  });

  it('updates from the current value and keeps object identity between renders', () => {
    const { wrapper } = setup();
    const { result, rerender } = renderHook(() => usePreference('hidden', [] as string[]), {
      wrapper,
    });
    act(() => result.current[1]((current) => [...current, 'cpu']));
    act(() => result.current[1]((current) => [...current, 'memory']));
    expect(result.current[0]).toEqual(['cpu', 'memory']);
    const first = result.current[0];
    rerender();
    expect(result.current[0]).toBe(first);
  });

  it('keeps value and setter while an inline isValid changes', () => {
    const { wrapper } = setup({
      initial: { [preferenceKey('alice', 'carbon', 'filter')]: '{"pool":"ci"}' },
    });
    let allowed = 'ci';
    const { result, rerender } = renderHook(
      () =>
        usePreference(
          'filter',
          { pool: 'all' },
          {
            isValid: (value): value is { pool: string } =>
              (value as { pool: string }).pool === allowed,
          },
        ),
      { wrapper },
    );
    const [value, setValue] = result.current;
    rerender();
    expect(result.current[0]).toBe(value);
    expect(result.current[1]).toBe(setValue);

    allowed = 'mine';
    rerender();
    expect(result.current[0]).toEqual({ pool: 'all' });
    act(() => setValue((current) => ({ pool: current.pool === 'all' ? 'mine' : 'stale' })));
    expect(result.current[0]).toEqual({ pool: 'mine' });
  });

  it('follows a fallback that changes while nothing is stored', () => {
    const { wrapper } = setup();
    let fallback = { pool: 'all' };
    const { result, rerender } = renderHook(() => usePreference('pool', { ...fallback }), {
      wrapper,
    });
    const first = result.current[0];
    rerender();
    expect(result.current[0]).toBe(first);

    fallback = { pool: 'mine' };
    rerender();
    expect(result.current[0]).toEqual({ pool: 'mine' });
    act(() => result.current[1]((current) => ({ pool: `${current.pool}!` })));
    expect(result.current[0]).toEqual({ pool: 'mine!' });
  });

  it('falls back when the stored value is broken or no longer valid', () => {
    const { wrapper } = setup({
      initial: {
        [preferenceKey('alice', 'carbon', 'broken')]: '{not json',
        [preferenceKey('alice', 'carbon', 'view')]: '"table"',
      },
    });
    const isView = (value: unknown): value is 'list' | 'grid' =>
      value === 'list' || value === 'grid';
    const { result } = renderHook(
      () => ({
        broken: usePreference('broken', 3),
        view: usePreference<'list' | 'grid'>('view', 'list', { isValid: isView }),
      }),
      { wrapper },
    );
    expect(result.current.broken[0]).toBe(3);
    expect(result.current.view[0]).toBe('list');
  });
});
