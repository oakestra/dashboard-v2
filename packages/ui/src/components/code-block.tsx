import type * as React from 'react';
import { focusRingInsetClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { CopyButton } from './copy-button';

interface CodeBlockProps {
  code: string;
  /** Shown as a label only; there is no syntax highlighting. */
  language?: string;
  title?: string;
  copy?: boolean;
  /** Wraps long lines instead of scrolling sideways. */
  wrap?: boolean;
  /** Any CSS length; the block scrolls beyond it. */
  maxHeight?: string | number;
  className?: string;
}

function CodeBlock({
  code,
  language,
  title,
  copy = true,
  wrap = false,
  maxHeight,
  className,
}: CodeBlockProps) {
  const hasHeader = Boolean(title || language || copy);
  return (
    <figure className={cn('bg-muted/30 overflow-hidden rounded-lg border', className)}>
      {hasHeader ? (
        <figcaption className="flex items-center justify-between gap-2 border-b px-3 py-1">
          <span className="text-muted-foreground flex min-w-0 items-center gap-2 text-xs">
            {title ? (
              <span className="text-foreground truncate font-medium" title={title}>
                {title}
              </span>
            ) : null}
            {language ? <span>{language}</span> : null}
          </span>
          {copy ? <CopyButton value={code} label={title ? `Copy ${title}` : 'Copy code'} /> : null}
        </figcaption>
      ) : null}
      <pre
        // Keyboard users need focus on a scrollable region to scroll it.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        style={maxHeight === undefined ? undefined : { maxHeight }}
        className={cn(
          'overflow-auto p-3 font-mono text-xs leading-relaxed',
          focusRingInsetClassName,
          wrap && 'break-words whitespace-pre-wrap',
        )}
      >
        <code>{code}</code>
      </pre>
    </figure>
  );
}

function InlineCode({ className, ...props }: React.ComponentProps<'code'>) {
  return (
    <code
      className={cn('bg-muted rounded-sm border px-1 py-0.5 font-mono text-[0.85em]', className)}
      {...props}
    />
  );
}

export { CodeBlock, InlineCode };
export type { CodeBlockProps };
