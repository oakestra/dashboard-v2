import { ArrowDownToLineIcon, DownloadIcon, ScrollTextIcon, WrapTextIcon } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type * as React from 'react';

import { downloadText } from '../lib/download';
import { focusRingInsetClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { Button } from './button';
import { CopyButton } from './copy-button';
import { EmptyState } from './empty-state';
import { RelativeTime } from './relative-time';
import { Toggle } from './toggle';

interface LogViewerProps {
  /** The whole output. Newer versions of it may drop lines at the start, as a tail does. */
  text: string | null | undefined;
  /** Names the scroll area and the buttons: "Logs" gives "Copy logs". */
  label?: string;
  /** When the output was last fetched. */
  updatedAt?: React.ComponentProps<typeof RelativeTime>['value'];
  /** File name. Adds a download button. */
  downloadAs?: string;
  /** Starts at the end and stays there while output arrives, until the reader scrolls up. */
  defaultFollow?: boolean;
  /** Breaks long lines instead of scrolling sideways. */
  defaultWrap?: boolean;
  /** Only the last lines are drawn, copying and downloading take all of them. */
  maxLines?: number;
  emptyTitle?: React.ReactNode;
  emptyDescription?: React.ReactNode;
  className?: string;
  /** A CSS length or a number of pixels; the log scrolls beyond it. */
  maxHeight?: string | number;
}

const AT_END_PX = 24;

/** The last `count` lines and how many came before them. */
function tail(text: string, count: number): { shown: string; hidden: number } {
  // A final line break ends the last line, it does not start another one.
  let start = text.endsWith('\n') ? text.length - 1 : text.length;
  for (let line = 0; line < count; line += 1) {
    // lastIndexOf reads a negative position as 0 and would find a break there again.
    start = start <= 0 ? -1 : text.lastIndexOf('\n', start - 1);
    if (start === -1) return { shown: text, hidden: 0 };
  }
  let hidden = 1;
  for (let at = text.indexOf('\n'); at < start; at = text.indexOf('\n', at + 1)) hidden += 1;
  return { shown: text.slice(start + 1), hidden };
}

/** How much of the end of `previous` is the start of `next`; 0 for unrelated texts. */
function overlap(previous: string, next: string): number {
  if (next.startsWith(previous)) return previous.length;
  const probe = next.slice(0, 200);
  let at = previous.indexOf(probe);
  // Repetitive output matches in many places, so give up after 50 tries.
  for (let tries = 0; at !== -1 && tries < 50; tries += 1) {
    if (next.startsWith(previous.slice(at))) return previous.length - at;
    at = previous.indexOf(probe, at + 1);
  }
  return 0;
}

/** Where the line of the character at `offset` starts, in px below the first line. */
function lineTop(element: HTMLElement, offset: number): number {
  const node = element.firstChild;
  if (!node) return 0;
  const topOf = (at: number) => {
    const range = document.createRange();
    range.setStart(node, at);
    range.setEnd(node, at + 1);
    return range.getBoundingClientRect().top;
  };
  return topOf(offset) - topOf(0);
}

/**
 * Height of the lines that `next` has dropped from the start of `previous`, which was `height`
 * tall. The old text is no longer in the DOM, so this measures the lines both have.
 */
function droppedHeight(element: HTMLElement, previous: string, next: string, height: number) {
  const kept = overlap(previous, next);
  if (kept === 0 || kept === previous.length) return 0;
  // Output without a line break at its end gets one with the next line.
  const added = next[kept] === '\n' ? kept + 1 : kept;
  const keptHeight =
    added < next.length ? lineTop(element, added) : element.getBoundingClientRect().height;
  return Math.max(0, height - keptHeight);
}

/**
 * The text output of a process, following its end like `tail -f`. Scrolling up stops that, and new
 * output then leaves the lines in view where they are. Hosts give it the full text on every
 * refresh.
 */
function LogViewer({
  text,
  label = 'Logs',
  updatedAt,
  downloadAs,
  defaultFollow = true,
  defaultWrap = true,
  maxLines = 5000,
  emptyTitle = 'No logs yet',
  emptyDescription,
  className,
  maxHeight = '24rem',
}: LogViewerProps) {
  const [follow, setFollow] = useState(defaultFollow);
  const [wrap, setWrap] = useState(defaultWrap);
  const { shown, hidden } = useMemo(() => tail(text ?? '', maxLines), [text, maxLines]);
  const ref = useRef<HTMLPreElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // What was on screen before this render: the text, its size and the reader's place in it.
  const last = useRef({ text: shown, height: 0, width: 0, top: 0 });

  useLayoutEffect(() => {
    const element = ref.current;
    const lines = content.current;
    if (!element || !lines) return;
    const { current: before } = last;
    const { width, height } = lines.getBoundingClientRect();
    let { top } = before;
    if (follow) {
      top = element.scrollHeight;
    } else if (before.text !== shown && before.width === width) {
      top = Math.max(0, top - droppedHeight(lines, before.text, shown, before.height));
    }
    if (top !== before.top) element.scrollTop = top;
    last.current = { text: shown, width, height, top: follow ? element.scrollTop : top };
  }, [shown, follow, wrap]);

  if (!shown) {
    return (
      <EmptyState
        icon={<ScrollTextIcon />}
        title={emptyTitle}
        description={emptyDescription}
        size="sm"
        className={className}
      />
    );
  }

  const what = label.charAt(0).toLowerCase() + label.slice(1);
  return (
    <div data-slot="log-viewer" className={cn('flex min-w-0 flex-col gap-2', className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {updatedAt === undefined || updatedAt === null ? null : (
          <p className="text-xs text-muted-foreground">
            Updated <RelativeTime value={updatedAt} />
          </p>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Toggle size="sm" className="px-2" pressed={follow} onPressedChange={setFollow}>
            <ArrowDownToLineIcon aria-hidden />
            Follow
          </Toggle>
          <Toggle size="sm" className="px-2" pressed={wrap} onPressedChange={setWrap}>
            <WrapTextIcon aria-hidden />
            Wrap
          </Toggle>
          <CopyButton value={text ?? ''} label={`Copy ${what}`} text="Copy" variant="outline" />
          {downloadAs ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Download ${what}`}
              onClick={() => downloadText(downloadAs, text ?? '')}
            >
              <DownloadIcon aria-hidden />
              Download
            </Button>
          ) : null}
        </div>
      </div>
      {hidden > 0 ? (
        <p className="text-xs text-muted-foreground">
          The last {maxLines.toLocaleString()} lines. {hidden.toLocaleString()} older lines are not
          shown, copying{downloadAs ? ' and downloading include' : ' includes'} them.
        </p>
      ) : null}
      <pre
        ref={ref}
        // Not role="log": that is a live region, and the text is replaced as a whole, so every
        // refresh would be read out from the start.
        role="region"
        aria-label={label}
        // Keyboard users need focus on a scrollable region to scroll it.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        onScroll={(event) => {
          const element = event.currentTarget;
          const { top } = last.current;
          // The browser rounds the scrollTop set above. Storing the rounded value would make the
          // lines drift with every refresh.
          if (Math.abs(element.scrollTop - top) < 1) return;
          last.current.top = element.scrollTop;
          const atEnd = element.scrollHeight - element.scrollTop - element.clientHeight < AT_END_PX;
          // Compared with the last position, because a text that got shorter also ends up at the
          // end and must not turn Follow on.
          if (element.scrollTop < top && !atEnd) setFollow(false);
          else if (element.scrollTop > top && atEnd) setFollow(true);
        }}
        className={cn(
          'overflow-auto rounded-md bg-muted/40 p-3 font-mono text-xs leading-relaxed',
          wrap ? 'break-words whitespace-pre-wrap' : 'whitespace-pre',
          focusRingInsetClassName,
        )}
        style={{ maxHeight }}
      >
        <div ref={content}>{shown}</div>
      </pre>
    </div>
  );
}

export { LogViewer };
export type { LogViewerProps };
