import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';

import { useTabParam } from './use-tab-param';

const at = (entry: string) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>;
  };

describe('useTabParam', () => {
  it('reads the tab from the URL and keeps the default out of it', () => {
    const { result } = renderHook(
      () => ({ tab: useTabParam(['overview', 'logs']), search: useLocation().search }),
      { wrapper: at('/x?tab=logs') },
    );
    expect(result.current.tab[0]).toBe('logs');
    act(() => result.current.tab[1]('overview'));
    expect(result.current.tab[0]).toBe('overview');
    expect(result.current.search).toBe('');
  });

  it('falls back to the first tab when the URL names one that does not exist', () => {
    const { result } = renderHook(() => useTabParam(['overview', 'logs']), {
      wrapper: at('/x?tab=gone'),
    });
    expect(result.current[0]).toBe('overview');
  });
});
