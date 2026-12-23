import type * as React from 'react';
import { cn } from '../lib/utils';
import { CopyButton } from './copy-button';

interface CopyableValueProps extends Omit<React.ComponentProps<'span'>, 'children'> {
  value: string;
  /** Name of the copy button: "Copy worker ID". */
  label: string;
}

/**
 * An id, address or path on one line with a copy button. It is cut off where the room ends; the
 * full value is the tooltip and what gets copied.
 */
function CopyableValue({ value, label, className, ...props }: CopyableValueProps) {
  return (
    <span
      data-slot="copyable-value"
      className={cn('inline-flex max-w-full min-w-0 items-center gap-1', className)}
      {...props}
    >
      <span title={value} className="truncate font-mono">
        {value}
      </span>
      <CopyButton value={value} label={label} size="icon-xs" className="shrink-0" />
    </span>
  );
}

export { CopyableValue };
export type { CopyableValueProps };
