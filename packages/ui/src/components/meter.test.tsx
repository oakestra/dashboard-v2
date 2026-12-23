import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Meter } from './meter';

const fill = () => document.querySelector<HTMLElement>('[data-slot=meter-fill]')!;

describe('Meter', () => {
  it('names the limit and says the value in words', () => {
    render(<Meter label="Memory" value={12} max={16} valueText="12 of 16 GB" />);
    const meter = screen.getByRole('meter', { name: 'Memory' });
    expect(meter).toHaveAttribute('aria-valuenow', '75');
    expect(meter).toHaveAttribute('aria-valuetext', '12 of 16 GB');
    expect(meter).toHaveTextContent('Memory12 of 16 GB');
    expect(fill().style.width).toBe('75%');
  });

  it('falls back to the percentage, which may pass the limit while the bar does not', () => {
    render(<Meter label="Tokens" value={130} />);
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', '130%');
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '100');
    expect(fill().style.width).toBe('100%');
  });

  it('does not round up to a limit that is not reached', () => {
    render(<Meter label="Tokens" value={99.7} />);
    expect(screen.getByRole('meter')).toHaveAttribute('aria-valuetext', '99%');
  });

  it('shows a limit of 0 as used up', () => {
    render(<Meter label="Tokens" value={0} max={0} valueText="0 of 0" />);
    expect(fill().style.width).toBe('100%');
  });

  it('is neutral until the caller sets a tone', () => {
    const { rerender } = render(<Meter label="Tokens" value={99} />);
    expect(screen.getByRole('meter')).not.toHaveAttribute('data-tone');
    rerender(<Meter label="Tokens" value={99} tone="warning" />);
    expect(fill()).toHaveClass('bg-warning');
    expect(screen.getByText('99%')).toHaveClass('text-warning');
  });
});
