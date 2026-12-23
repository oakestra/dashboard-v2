import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MessageList } from './message-list';

// jsdom has no layout, so the tests set the sizes and say when they changed.
let resized: () => void = () => {};
const size = { scrollHeight: 0, clientHeight: 100 };

beforeEach(() => {
  size.scrollHeight = 0;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  let top = 0;
  const { prototype } = window.HTMLElement;
  vi.spyOn(prototype, 'scrollHeight', 'get').mockImplementation(() => size.scrollHeight);
  vi.spyOn(prototype, 'clientHeight', 'get').mockImplementation(() => size.clientHeight);
  vi.spyOn(prototype, 'scrollTop', 'get').mockImplementation(() => top);
  vi.spyOn(prototype, 'scrollTop', 'set').mockImplementation((value) => {
    top = Math.max(0, Math.min(value, size.scrollHeight - size.clientHeight));
  });
});
afterEach(() => vi.unstubAllGlobals());

const list = () => screen.getByRole('log', { name: 'Conversation' });
const button = () => screen.queryByRole('button', { name: 'Latest message' });
const grow = (height: number) =>
  act(() => {
    size.scrollHeight = height;
    resized();
  });
const scrollTo = (top: number) => {
  list().scrollTop = top;
  fireEvent.scroll(list());
};

describe('MessageList', () => {
  it('shows what to do while there are no messages, inside the log', () => {
    const { rerender } = render(<MessageList empty="Ask something">{[]}</MessageList>);
    expect(list()).toHaveTextContent('Ask something');
    rerender(
      <MessageList empty="Ask something">
        {[<p key="1">Hello</p>]}
        {null}
      </MessageList>,
    );
    expect(list()).toHaveTextContent(/^Hello$/);
  });

  it('follows the end until the reader scrolls up, even by a little', () => {
    render(<MessageList>Hello</MessageList>);
    grow(500);
    expect(list().scrollTop).toBe(400);
    grow(600);
    expect(list().scrollTop).toBe(500);

    scrollTo(495);
    expect(button()).toBeNull();
    grow(700);
    expect(list().scrollTop).toBe(495);
    expect(button()).toBeVisible();

    scrollTo(590);
    expect(button()).toBeNull();
    grow(800);
    expect(list().scrollTop).toBe(700);
  });

  it('keeps following when a message grows between a scroll and its event', () => {
    render(<MessageList>Hello</MessageList>);
    grow(500);
    size.scrollHeight = 900;
    fireEvent.scroll(list());
    expect(list().scrollTop).toBe(800);
    expect(button()).toBeNull();
  });

  it('goes to the latest message, follows again and keeps the focus in the list', async () => {
    render(<MessageList>Hello</MessageList>);
    grow(500);
    scrollTo(0);
    await userEvent.click(button()!);
    expect(list().scrollTop).toBe(400);
    expect(list()).toHaveFocus();
    expect(button()).toBeNull();
    grow(600);
    expect(list().scrollTop).toBe(500);
  });

  it('stays where it is when the reader opens something in a message', async () => {
    render(
      <MessageList>
        <details>
          <summary>Reasoning</summary>
          Because
        </details>
      </MessageList>,
    );
    grow(500);
    await userEvent.click(screen.getByText('Reasoning'));
    grow(700);
    expect(list().scrollTop).toBe(400);
    expect(button()).toBeVisible();
    grow(500);
    expect(button()).toBeNull();
    grow(550);
    expect(list().scrollTop).toBe(450);
  });

  it('gives out the scrolling element', () => {
    const ref = { current: null as HTMLDivElement | null };
    render(<MessageList ref={ref}>Hello</MessageList>);
    expect(ref.current).toBe(list());
  });
});
