import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Progress } from './progress';

const bar = () => screen.getByRole('progressbar', { name: 'Upload' });
const indicator = () => bar().querySelector<HTMLElement>('[data-slot=progress-indicator]')!;

describe('Progress', () => {
  it('draws the share of max and keeps it on the track', () => {
    const { rerender } = render(<Progress aria-label="Upload" value={3} max={4} />);
    expect(bar()).toHaveAttribute('aria-valuenow', '3');
    expect(indicator().style.transform).toBe('translateX(-25%)');

    rerender(<Progress aria-label="Upload" value={140} />);
    expect(bar()).toHaveAttribute('aria-valuenow', '100');
    expect(indicator().style.transform).toBe('translateX(0%)');
  });

  it('is animated and has no value while the share is unknown', () => {
    const { rerender } = render(<Progress aria-label="Upload" value={null} />);
    expect(bar()).not.toHaveAttribute('aria-valuenow');
    expect(bar()).toHaveAttribute('data-state', 'indeterminate');
    expect(indicator().className).toContain('animate-');
    expect(indicator().style.transform).toBe('');

    rerender(<Progress aria-label="Upload" value={0} />);
    expect(bar()).toHaveAttribute('aria-valuenow', '0');
    expect(indicator().className).not.toContain('animate-');
  });

  it('takes a tone', () => {
    render(<Progress aria-label="Upload" value={50} tone="destructive" />);
    expect(indicator()).toHaveClass('bg-destructive');
    expect(indicator()).not.toHaveClass('bg-primary');
  });
});
