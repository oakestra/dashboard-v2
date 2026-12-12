import type * as React from 'react';
import { useHeadingLevel } from '../lib/heading-level';
import { cn } from '../lib/utils';

interface EmptyStateProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Usually a Button; rendered below the description. */
  actions?: React.ReactNode;
  /** Defaults to one level below the surrounding page or section, or h3 when used on its own. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** A dashed frame, for an empty state that stands in for a list or card on the page. */
  framed?: boolean;
  /** `sm` for an empty state inside a card or chart: less padding and a smaller icon. */
  size?: 'default' | 'sm';
}

function EmptyState({
  icon,
  title,
  description,
  actions,
  headingLevel,
  framed = false,
  size = 'default',
  className,
  ...props
}: EmptyStateProps) {
  const Heading = `h${useHeadingLevel(headingLevel, 3)}` as const;
  return (
    <div
      data-slot="empty-state"
      data-size={size === 'sm' ? 'sm' : undefined}
      className={cn(
        'flex flex-col items-center justify-center gap-1.5 rounded-lg px-6 text-center',
        size === 'sm' ? 'py-6' : 'py-12',
        framed && 'border border-dashed',
        className,
      )}
      {...props}
    >
      {icon ? (
        <div
          aria-hidden
          className={cn(
            'mb-1 text-muted-foreground [&_svg]:stroke-[1.5]',
            size === 'sm'
              ? "[&_svg:not([class*='size-'])]:size-5"
              : "[&_svg:not([class*='size-'])]:size-6",
          )}
        >
          {icon}
        </div>
      ) : null}
      <Heading className="font-semibold">{title}</Heading>
      {description ? (
        <p className="max-w-sm text-sm text-pretty text-muted-foreground">{description}</p>
      ) : null}
      {actions ? <div className="mt-2">{actions}</div> : null}
    </div>
  );
}

export { EmptyState };
export type { EmptyStateProps };
