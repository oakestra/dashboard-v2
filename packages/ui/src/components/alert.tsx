import type * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/utils';

const alertVariants = cva(
  'relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-lg border px-4 py-3 text-sm has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-3 [&>svg]:size-4 [&>svg]:translate-y-0.5 [&>svg]:text-current',
  {
    variants: {
      variant: {
        default: 'bg-card text-card-foreground',
        // The card surface with a toned edge: a tint of amber on the gray page turns muddy. Only the
        // title and icon take the tone color, a whole description in it would be hard to read.
        destructive:
          'border-destructive/40 bg-card text-destructive *:data-[slot=alert-description]:text-foreground/80',
        warning:
          'border-warning/40 bg-card text-warning *:data-[slot=alert-description]:text-foreground/80',
        success:
          'border-success/30 bg-success/5 text-success *:data-[slot=alert-description]:text-foreground/80 dark:bg-success/10',
        info: 'border-info/30 bg-info/5 text-info *:data-[slot=alert-description]:text-foreground/80 dark:bg-info/10',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

interface AlertProps extends React.ComponentProps<'div'>, VariantProps<typeof alertVariants> {}

// `alert` interrupts what a screen reader is saying, so it is for problems only. A plain notice is
// part of the page and announces nothing.
const VARIANT_ROLES = {
  default: undefined,
  destructive: 'alert',
  warning: 'alert',
  success: 'status',
  info: 'status',
} as const;

function Alert({ className, variant, ...props }: AlertProps) {
  return (
    <div
      data-slot="alert"
      role={VARIANT_ROLES[variant ?? 'default']}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-title"
      className={cn('col-start-2 min-h-4 font-medium', className)}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        'col-start-2 grid justify-items-start gap-1 text-sm text-muted-foreground [&_p]:leading-relaxed',
        className,
      )}
      {...props}
    />
  );
}

export { Alert, AlertTitle, AlertDescription };
export type { AlertProps };
