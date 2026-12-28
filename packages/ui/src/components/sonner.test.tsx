import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { toast, Toaster } from './sonner';

describe('Toaster', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stays above the save bar', async () => {
    // jsdom has none; Sonner follows the system theme through it.
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
    render(<Toaster position="bottom-right" />);
    act(() => {
      toast('Saved');
    });
    const list = (await screen.findByText('Saved')).closest('ol');
    expect(list?.style.getPropertyValue('--offset-bottom')).toContain('--oak-bottom-bar');
    expect(list?.style.getPropertyValue('--mobile-offset-bottom')).toContain('--oak-bottom-bar');
    expect(list?.style.getPropertyValue('--offset-right')).toBe('24px');
  });
});
