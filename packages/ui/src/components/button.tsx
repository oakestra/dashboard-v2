import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircleIcon } from 'lucide-react';
import { focusRingClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { Slot } from 'radix-ui';

// The pressed state is a one-pixel drop instead of a darker fill: it reads the same on every
// variant, including the transparent ones, and keeps the colours of the theme untouched.
const pressed = 'active:translate-y-px';

// A gap between a solid fill and the ring, or the ring only looks like a bigger button.
const filledFocus = 'focus-visible:ring-offset-1 focus-visible:ring-offset-background';

const buttonVariants = cva(
  [
    focusRingClassName,
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default: cn(
          'bg-primary-fill text-primary-fill-foreground shadow-xs hover:bg-primary-fill/90',
          filledFocus,
          pressed,
        ),
        destructive: cn(
          'bg-destructive text-destructive-foreground hover:bg-destructive/90',
          filledFocus,
          pressed,
        ),
        outline: cn(
          'border border-input bg-card shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:hover:bg-input/50',
          pressed,
        ),
        secondary: cn('bg-secondary text-secondary-foreground hover:bg-secondary/80', pressed),
        ghost: cn('hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50', pressed),
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2 has-[>svg]:px-3',
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: 'h-8 gap-1.5 rounded-md px-3 has-[>svg]:px-2.5',
        lg: 'h-10 rounded-md px-6 has-[>svg]:px-4',
        icon: 'size-9',
        'icon-xs': "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        'icon-sm': 'size-8',
        'icon-lg': 'size-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

interface ButtonProps extends React.ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /**
   * The action is running: a spinner takes the place of the leading icon (or goes before the
   * label), the button is disabled and `aria-busy`. Ignored with `asChild`, because the child
   * (usually a link) owns its content and has no disabled state.
   */
  pending?: boolean;
}

// A leading icon is an element that is not a plain HTML text element, such as a lucide icon or
// an <svg>. A <span> label stays, so the button never loses its text.
function isLeadingIcon(node: React.ReactNode): boolean {
  if (!React.isValidElement(node)) return false;
  return typeof node.type !== 'string' || node.type === 'svg';
}

function withSpinner(children: React.ReactNode): React.ReactNode {
  const spinner = <LoaderCircleIcon key="loading" aria-hidden className="animate-spin" />;
  const nodes = React.Children.toArray(children);
  if (nodes.length > 0 && isLeadingIcon(nodes[0])) return [spinner, ...nodes.slice(1)];
  return [spinner, ...nodes];
}

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  pending = false,
  disabled,
  type,
  children,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, className }));
  if (asChild) {
    const slotProps = { ...props, type, disabled };
    return (
      <Slot.Root
        data-slot="button"
        data-variant={variant}
        data-size={size}
        className={classes}
        {...slotProps}
      >
        {children}
      </Slot.Root>
    );
  }

  return (
    <button
      // HTML defaults to `submit`, which makes any button placed in a form save it.
      type={type ?? 'button'}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={classes}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending ? withSpinner(children) : children}
    </button>
  );
}

export { Button, buttonVariants };
export type { ButtonProps };
