import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LogViewer } from './log-viewer';

const LINE = 10;
const VIEW = 100;
const lines = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, index) => `line ${from + index}\n`).join('');

const area = () => screen.getByRole('region', { name: 'Logs' });
const follow = () => screen.getByRole('button', { name: 'Follow' });
const countLines = (text: string) => text.split('\n').length - 1;

describe('LogViewer', () => {
  // jsdom has no layout, so every line is LINE pixels high in a window of VIEW pixels.
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return countLines(this.textContent) * LINE;
    });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return { width: 300, height: countLines(this.textContent) * LINE } as DOMRect;
    });
    Range.prototype.getBoundingClientRect = function () {
      const before = this.startContainer.textContent?.slice(0, this.startOffset) ?? '';
      return { top: countLines(before) * LINE } as DOMRect;
    };
  });
  afterEach(() => {
    Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
  });

  const scrollTo = (top: number) => {
    area().scrollTop = top;
    fireEvent.scroll(area());
  };

  it('follows the end until the reader scrolls up, and again from the end on', () => {
    const { rerender } = render(<LogViewer text={lines(0, 50)} />);
    expect(area().scrollTop).toBe(500);
    // The browser clamps to the last full window and reports it.
    scrollTo(400);
    expect(follow()).toHaveAttribute('aria-pressed', 'true');

    scrollTo(200);
    expect(follow()).toHaveAttribute('aria-pressed', 'false');
    rerender(<LogViewer text={lines(0, 80)} />);
    expect(area().scrollTop).toBe(200);

    scrollTo(700);
    expect(follow()).toHaveAttribute('aria-pressed', 'true');
    rerender(<LogViewer text={lines(0, 100)} />);
    expect(area().scrollTop).toBe(1000);
  });

  it('keeps the lines in view when the output drops old ones', () => {
    const { rerender } = render(<LogViewer text={lines(0, 100)} />);
    scrollTo(900);
    scrollTo(500);
    rerender(<LogViewer text={lines(30, 120)} />);
    expect(area().scrollTop).toBe(200);
    // Unrelated output has no lines to keep in view.
    rerender(<LogViewer text={'restarted\n'.repeat(90)} />);
    expect(area().scrollTop).toBe(200);
  });

  it('does not follow because the output got shorter', () => {
    const { rerender } = render(<LogViewer text={lines(0, 100)} />);
    scrollTo(900);
    scrollTo(500);
    rerender(<LogViewer text={'restarted\n'.repeat(12)} />);
    scrollTo(20);
    expect(follow()).toHaveAttribute('aria-pressed', 'false');
  });

  it('jumps to the end when Follow is turned on, and toggles wrapping', async () => {
    const user = userEvent.setup();
    render(<LogViewer text={lines(0, 50)} defaultFollow={false} />);
    expect(area().scrollTop).toBe(0);
    await user.click(follow());
    expect(area().scrollTop).toBe(500);

    expect(area()).toHaveClass('whitespace-pre-wrap');
    await user.click(screen.getByRole('button', { name: 'Wrap' }));
    expect(area()).toHaveClass('whitespace-pre');
  });

  it('draws only the last lines of a large log and copies all of it', async () => {
    const user = userEvent.setup();
    const text = lines(0, 20_000);
    render(<LogViewer text={text} maxLines={100} />);
    expect(area().textContent).toBe(lines(19_900, 20_000));
    expect(screen.getByText(/19,900 older lines are not shown/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Copy logs' }));
    expect(await navigator.clipboard.readText()).toBe(text);
  });

  it.each([
    ['a\nb\nc', 3, 'a\nb\nc'],
    ['a\nb\nc\n', 3, 'a\nb\nc\n'],
    ['a\nb\nc\n', 2, 'b\nc\n'],
    ['\nb\nc', 2, 'b\nc'],
  ])('cuts %j to %i lines', (text, maxLines, shown) => {
    render(<LogViewer text={text} maxLines={maxLines} />);
    expect(area().textContent).toBe(shown);
  });

  it('offers a download, the age and an empty state', () => {
    const { rerender } = render(
      <LogViewer text="up" label="Container output" updatedAt={Date.now()} downloadAs="out.log" />,
    );
    expect(screen.getByRole('button', { name: 'Download container output' })).toBeVisible();
    expect(screen.getByText(/^Updated/)).toBeVisible();
    rerender(<LogViewer text={undefined} emptyDescription="Nothing was written." />);
    expect(screen.getByRole('heading', { name: 'No logs yet' })).toBeVisible();
    expect(screen.getByText('Nothing was written.')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('takes its height limit as a CSS length', () => {
    const { rerender } = render(<LogViewer text="one" />);
    expect(area().style.maxHeight).toBe('24rem');

    rerender(<LogViewer text="one" maxHeight={120} />);
    expect(area().style.maxHeight).toBe('120px');
  });
});
