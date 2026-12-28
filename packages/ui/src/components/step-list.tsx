import { AlertTriangleIcon, CheckIcon, ChevronDownIcon, Loader2Icon, LockIcon } from 'lucide-react';
import { useId } from 'react';
import type * as React from 'react';
import { HeadingLevelProvider, useHeadingLevel } from '../lib/heading-level';
import { focusRingClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { Progress } from './progress';

/**
 * - `todo`: not started. The marker is the number of the step.
 * - `active`: the system is working on it.
 * - `blocked`: waits for another step.
 * - `failed`: somebody has to act.
 */
type StepStatus = 'todo' | 'active' | 'done' | 'blocked' | 'failed';

const STATUS_TEXT: Record<StepStatus, string> = {
  todo: 'to do',
  active: 'in progress',
  done: 'done',
  blocked: 'blocked',
  failed: 'failed',
};

const MARKER: Record<StepStatus, { className?: string; icon?: React.ReactNode }> = {
  todo: { className: 'before:content-[counter(oak-step)]' },
  active: { className: 'text-info', icon: <Loader2Icon className="animate-spin" /> },
  done: { className: 'text-success', icon: <CheckIcon /> },
  blocked: { className: 'bg-muted text-muted-foreground', icon: <LockIcon /> },
  failed: { className: 'border-destructive text-destructive', icon: <AlertTriangleIcon /> },
};

interface StepListProps extends Omit<React.ComponentProps<'ol'>, 'aria-label'> {
  /** Name of the list: "Setup steps". */
  label: string;
  /** With `total`: draws "2/4 done" and a bar above the steps. */
  done?: number;
  total?: number;
}

/**
 * Steps that are done in order, such as the first setup of an addon. It only draws: which step is
 * open and when the list is hidden is up to you.
 */
function StepList({ label, done, total, className, ...props }: StepListProps) {
  const list = (
    <ol
      aria-label={label}
      data-slot="step-list"
      className={cn('divide-y [counter-reset:oak-step]', className)}
      {...props}
    />
  );
  if (done === undefined || total === undefined) return list;
  const text = `${done}/${total} done`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Progress
          aria-label={label}
          value={done}
          max={total}
          getValueLabel={() => `${done} of ${total} done`}
        />
        <span aria-hidden className="shrink-0 text-sm text-muted-foreground tabular-nums">
          {text}
        </span>
      </div>
      {list}
    </div>
  );
}

interface StepBaseProps extends Omit<React.ComponentProps<'li'>, 'title'> {
  status: StepStatus;
  title: React.ReactNode;
  /** What it is for, or what is wrong. */
  description?: React.ReactNode;
  /** The button or link that gets the step done. */
  action?: React.ReactNode;
  /** Adds a muted "(optional)" after the title. */
  optional?: boolean;
  /** More below the description: a list of checks, a snippet. */
  children?: React.ReactNode;
}

/** Pass both to make the step collapsible: closed it is only its title. */
type StepOpenProps =
  | { open: boolean; onOpenChange: (open: boolean) => void }
  | { open?: undefined; onOpenChange?: undefined };

type StepProps = StepBaseProps & StepOpenProps;

/** One step of a `StepList`. */
function Step({
  status,
  title,
  description,
  action,
  optional = false,
  open,
  onOpenChange,
  className,
  children,
  ...props
}: StepProps) {
  const bodyId = useId();
  const level = useHeadingLevel(undefined, 3);
  const Heading = `h${level}` as const;
  const collapsible = open !== undefined;
  const shown = open ?? true;
  const { className: markerClassName, icon } = MARKER[status];
  const heading = (
    <>
      {title}
      {optional ? <span className="font-normal text-muted-foreground"> (optional)</span> : null}
      <span className="sr-only">, {STATUS_TEXT[status]}</span>
    </>
  );
  const body = shown && (description || children) && (
    <div className="flex min-w-0 flex-col gap-3">
      {description ? (
        <div className="max-w-readable text-sm text-pretty text-muted-foreground">
          {description}
        </div>
      ) : null}
      {children ? <HeadingLevelProvider level={level}>{children}</HeadingLevelProvider> : null}
    </div>
  );
  return (
    <li
      data-slot="step"
      data-status={status}
      className={cn('flex gap-3 py-3 [counter-increment:oak-step] first:pt-0 last:pb-0', className)}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums [&_svg]:size-3.5',
          markerClassName,
        )}
      >
        {icon}
      </span>
      <div
        className={cn(
          'flex min-w-0 flex-1 gap-x-4 gap-y-3',
          // A flat step has its button at the right, below the text on a phone. An open one is a
          // small section of its own, with the button at its end.
          collapsible ? 'flex-col gap-y-2' : 'flex-col sm:flex-row sm:items-start',
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Heading
            className={cn(
              'text-sm leading-6 font-medium',
              status === 'done' && 'font-normal text-muted-foreground',
            )}
          >
            {collapsible ? (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={open ? bodyId : undefined}
                onClick={() => onOpenChange?.(!open)}
                className={cn(
                  'flex w-full items-start justify-between gap-2 rounded-sm text-left hover:text-foreground',
                  focusRingClassName,
                )}
              >
                <span className="min-w-0">{heading}</span>
                <ChevronDownIcon
                  aria-hidden
                  className={cn(
                    'mt-1 size-4 shrink-0 text-muted-foreground transition-transform duration-200',
                    open && 'rotate-180',
                  )}
                />
              </button>
            ) : (
              heading
            )}
          </Heading>
          {collapsible ? null : body}
        </div>
        {collapsible ? (
          shown && (
            <div id={bodyId} className="flex flex-col gap-3">
              {body}
              {action ? <div className="flex flex-wrap gap-2">{action}</div> : null}
            </div>
          )
        ) : action ? (
          <div className="flex shrink-0 flex-wrap gap-2">{action}</div>
        ) : null}
      </div>
    </li>
  );
}

export { Step, StepList };
export type { StepListProps, StepProps, StepStatus };
