import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StatusBadge, StatusDot, staleSurfaceClassName } from './status-badge';

describe('StatusBadge', () => {
  it('renders the label with its tone variant and a leading glyph', () => {
    render(<StatusBadge tone="destructive">Failed</StatusBadge>);
    const badge = screen.getByText('Failed');
    expect(badge).toHaveAttribute('data-tone', 'destructive');
    expect(badge).toHaveAttribute('data-variant', 'destructive');
    expect(badge.querySelector('[data-slot="status-dot"]')).not.toBeNull();
  });

  it('gives every tone its own glyph, so status does not rest on color alone', () => {
    const tones = ['success', 'warning', 'info', 'destructive', 'neutral'] as const;
    const { container } = render(
      <>
        {tones.map((tone) => (
          <StatusDot key={tone} tone={tone} />
        ))}
      </>,
    );
    const glyphs = [...container.querySelectorAll('[data-slot="status-dot"] > span')].map(
      (glyph) => glyph.className,
    );
    expect(new Set(glyphs).size).toBe(tones.length);
  });

  it('mutes healthy glyphs when quiet but keeps shapes and abnormal colors', () => {
    const { container } = render(
      <>
        <StatusDot tone="success" quiet />
        <StatusDot tone="success" />
        <StatusDot tone="destructive" quiet />
        <StatusDot tone="destructive" />
      </>,
    );
    const glyph = (i: number) =>
      container.querySelectorAll('[data-slot="status-dot"] > span')[i]?.className;
    expect(glyph(0)).toContain('bg-muted-foreground');
    expect(glyph(0)).toContain('rounded-full');
    expect(glyph(0)).not.toBe(glyph(1));
    expect(glyph(2)).toBe(glyph(3));
  });

  it('has a smaller size', () => {
    const { container } = render(<StatusDot tone="success" size="sm" />);
    expect(container.querySelector('[data-slot="status-dot"]')).toHaveClass('size-1.5');
  });

  it('replaces the dot with an icon or drops it', () => {
    const { rerender } = render(
      <StatusBadge tone="info" icon={<svg data-testid="spinner" />}>
        Installing
      </StatusBadge>,
    );
    expect(screen.getByTestId('spinner')).toBeInTheDocument();
    expect(document.querySelector('[data-slot="status-dot"]')).toBeNull();

    rerender(
      <StatusBadge tone="neutral" dot={false}>
        Disabled
      </StatusBadge>,
    );
    expect(document.querySelector('[data-slot="status-dot"]')).toBeNull();
  });

  it('marks a stale badge with a dashed glyph and the shared hatch, keeping the tone', () => {
    render(
      <StatusBadge tone="success" stale>
        Running
      </StatusBadge>,
    );
    const badge = screen.getByText('Running');
    expect(badge).toHaveAttribute('data-tone', 'success');
    expect(badge).toHaveAttribute('data-stale', 'true');
    expect(badge.className).toContain(staleSurfaceClassName);
    expect(badge.querySelector('[data-slot="status-dot"] > span')?.className).toContain(
      'border-dashed',
    );
  });
});
