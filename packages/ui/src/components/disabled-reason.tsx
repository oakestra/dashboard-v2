import * as React from 'react';
import { focusRingClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';

interface DisabledReasonProps {
  /** Why the control is disabled. Without one the child renders untouched. */
  reason?: React.ReactNode;
  /** The disabled control, usually a `Button`. */
  children: React.ReactElement;
  className?: string;
}

/**
 * Lets a disabled button say why it is disabled. A disabled button takes no pointer or keyboard
 * focus, so a wrapper span carries the tooltip and the focus, and points at the reason with
 * `aria-describedby`. For menu items use `RowMenuItem`'s `disabledReason` instead: tooltips on
 * disabled menu items cannot open.
 */
function DisabledReason({ reason, children, className }: DisabledReasonProps) {
  const id = React.useId();
  if (reason === undefined || reason === null || reason === '' || reason === false) return children;
  return (
    // Its own provider, with the shell's timing: a page rendered without one (an addon's unit
    // test, Storybook) would otherwise throw as soon as a control is disabled.
    <TooltipProvider delayDuration={300} skipDelayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            data-slot="disabled-reason"
            // The disabled control cannot take focus, so keyboard users reach the reason here.
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            aria-describedby={id}
            className={cn('inline-flex rounded-md', focusRingClassName, className)}
          >
            {children}
            <span id={id} className="sr-only">
              {reason}
            </span>
          </span>
        </TooltipTrigger>
        <TooltipContent>{reason}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export { DisabledReason };
export type { DisabledReasonProps };
