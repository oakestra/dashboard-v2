import { captionClassName, cn, formatRelativeTime, useNow } from '@oakestra/ui';

/** Its own component so the once-a-second tick does not rerender the board. */
export function UpdatedAgo({ updatedAt }: { updatedAt: number }) {
  const now = useNow(1_000);
  if (!Number.isFinite(updatedAt)) return null;
  return (
    <span className={cn(captionClassName, 'tabular-nums')} data-testid="board-updated">
      Updated {formatRelativeTime(updatedAt, now)}
    </span>
  );
}
