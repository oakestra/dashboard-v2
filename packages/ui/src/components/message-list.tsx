import { ArrowDownIcon } from 'lucide-react';
import { Children, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type * as React from 'react';

import { focusRingInsetClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { Button } from './button';

interface MessageListProps {
  /** The accessible name of the list. */
  label?: string;
  /** Shown while there are no children: what the chat is for, or a few examples. */
  empty?: React.ReactNode;
  /** The messages, oldest first. */
  children?: React.ReactNode;
  className?: string;
  /** The scrolling element, to bring a message into view yourself. */
  ref?: React.Ref<HTMLDivElement>;
}

/** Beyond this distance from the end the button to the latest message shows. */
const AWAY_PX = 24;

/**
 * The scrolling transcript of a chat. It follows the end while messages arrive or grow, until the
 * reader scrolls up or opens something in a message, and again once they are back at the end. It
 * fills a parent of limited height, such as a flex column.
 */
function MessageList({
  label = 'Conversation',
  empty,
  children,
  className,
  ref,
}: MessageListProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const lastTop = useRef(0);
  const [away, setAway] = useState(false);
  useImperativeHandle(ref, () => viewport.current!, []);

  /** Runs after every scroll and every change of size. */
  const update = () => {
    const element = viewport.current;
    if (!element) return;
    // Sizes are whole numbers and scrollTop is not, so the end can be off by one.
    const distance = () => element.scrollHeight - element.clientHeight - element.scrollTop;
    if (distance() <= 1) following.current = true;
    else if (following.current) element.scrollTop = element.scrollHeight;
    lastTop.current = element.scrollTop;
    setAway(!following.current && distance() > AWAY_PX);
  };

  useLayoutEffect(() => {
    // Watching sizes instead of `children` also covers images, messages that keep their own state
    // and a composer that takes some of the height.
    const observer = new ResizeObserver(() => update());
    observer.observe(viewport.current!);
    observer.observe(content.current!);
    return () => observer.disconnect();
  }, []);

  const isEmpty = Children.toArray(children).length === 0;

  return (
    <div
      data-slot="message-list"
      className={cn('relative flex min-h-0 min-w-0 flex-1 flex-col', className)}
    >
      {/* The list itself is not clickable, and a button in it that is pressed with a key clicks too. */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */}
      <div
        ref={viewport}
        role="log"
        aria-label={label}
        // Keyboard users need focus on a scrollable region to scroll it.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        onScroll={(event) => {
          const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
          // Only the direction tells the reader from new text: the end also gets further away
          // when a message grows between a scroll and its event.
          if (scrollTop < lastTop.current) following.current = false;
          else if (scrollTop > lastTop.current && scrollHeight - clientHeight - scrollTop < AWAY_PX)
            following.current = true;
          update();
        }}
        onClick={(event) => {
          // Following what a click opens would pull it away from under the pointer.
          if ((event.target as Element).closest('summary, [aria-expanded]'))
            following.current = false;
        }}
        className={cn(
          'flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto p-4',
          focusRingInsetClassName,
        )}
      >
        <div
          ref={content}
          className={cn(
            'mx-auto flex w-full max-w-readable shrink-0 flex-col gap-4 text-sm',
            isEmpty && 'my-auto',
          )}
        >
          {isEmpty ? empty : children}
        </div>
      </div>
      {away ? (
        <Button
          variant="outline"
          size="sm"
          // Solid in the dark theme too, because it covers text.
          className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-popover shadow-md active:translate-y-0 dark:bg-popover dark:hover:bg-accent"
          onClick={() => {
            following.current = true;
            update();
            // The button goes away and would take the focus with it.
            viewport.current?.focus({ preventScroll: true });
          }}
        >
          <ArrowDownIcon aria-hidden />
          Latest message
        </Button>
      ) : null}
    </div>
  );
}

export { MessageList };
export type { MessageListProps };
