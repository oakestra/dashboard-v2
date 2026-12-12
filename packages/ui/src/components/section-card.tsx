import * as React from 'react';
import { HeadingLevelProvider, useHeadingLevel } from '../lib/heading-level';
import { sectionTitleClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { CardAction, CardContent, CardDescription, CardFooter, CardHeader } from './card';

interface SectionCardProps extends Omit<React.ComponentProps<'section'>, 'title'> {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons or links aligned right of the title ("View all", "Add"). */
  actions?: React.ReactNode;
  /**
   * Defaults to one level below the surrounding page or section, or h2 when used on its own
   * (the page owns the h1).
   */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /**
   * Removes the content's side and bottom padding, for lists and tables that should run to the
   * card's edges. Give their rows `px-5` to line up with the title.
   */
  flush?: boolean;
  footer?: React.ReactNode;
  contentClassName?: string;
}

/**
 * A titled card section of a page: header with title, description and actions on the right,
 * then the content. The section is labelled by its title for screen readers.
 */
function SectionCard({
  title,
  description,
  actions,
  headingLevel,
  flush = false,
  footer,
  contentClassName,
  className,
  children,
  ...props
}: SectionCardProps) {
  const titleId = React.useId();
  const level = useHeadingLevel(headingLevel, 2);
  const Heading = `h${level}` as const;
  return (
    <section
      data-slot="section-card"
      aria-labelledby={titleId}
      className={cn(
        'flex min-w-0 flex-col gap-4 rounded-lg border bg-card py-5 text-card-foreground shadow-xs',
        flush && !footer && 'pb-0',
        className,
      )}
      {...props}
    >
      <CardHeader className="gap-1 px-5">
        <Heading id={titleId} data-slot="card-title" className={sectionTitleClassName}>
          {title}
        </Heading>
        {description ? <CardDescription>{description}</CardDescription> : null}
        {actions ? (
          <CardAction className="flex flex-wrap items-center gap-2">{actions}</CardAction>
        ) : null}
      </CardHeader>
      <CardContent
        className={cn(
          flush ? 'overflow-hidden rounded-b-lg px-0' : 'px-5 pb-0.5',
          contentClassName,
        )}
      >
        <HeadingLevelProvider level={level}>{children}</HeadingLevelProvider>
      </CardContent>
      {footer ? <CardFooter className="gap-2 px-5">{footer}</CardFooter> : null}
    </section>
  );
}

export { SectionCard };
export type { SectionCardProps };
