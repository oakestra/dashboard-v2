import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RelativeTime } from './relative-time';

describe('RelativeTime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-10T12:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders a time element with the ISO value and a title', () => {
    render(<RelativeTime value="2026-01-10T11:55:00Z" />);
    const time = screen.getByText('5 minutes ago');
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('datetime', '2026-01-10T11:55:00.000Z');
    expect(time.getAttribute('title')).toBeTruthy();
  });

  it('refreshes the text as time passes', () => {
    render(<RelativeTime value="2026-01-10T11:55:00Z" />);
    act(() => {
      vi.advanceTimersByTime(5 * 60_000);
    });
    expect(screen.getByText('10 minutes ago')).toBeInTheDocument();
  });

  it.each([null, undefined, 'not a date'])('renders the fallback for %s', (value) => {
    render(<RelativeTime value={value} fallback="never" />);
    expect(screen.getByText('never')).toBeInTheDocument();
    expect(document.querySelector('time')).toBeNull();
  });

  it('shows a value newer than its last refresh as now', () => {
    const { rerender } = render(<RelativeTime value="2026-01-10T11:55:00Z" />);
    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    rerender(<RelativeTime value={Date.now()} />);
    expect(screen.getByText('now')).toBeInTheDocument();
  });

  it('shows a planned time as the future', () => {
    const { rerender } = render(<RelativeTime value="2026-01-10T12:00:40Z" allowFuture />);
    expect(screen.getByText('in 40 seconds')).toBeInTheDocument();
    rerender(<RelativeTime value="2026-01-10T12:05:00Z" />);
    expect(screen.getByText('in 5 minutes')).toBeInTheDocument();
  });
});
