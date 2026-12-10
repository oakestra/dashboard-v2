import { useEffect, useState } from 'react';
import type * as React from 'react';
import { focusRingInsetClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { OutlineProvider, useOutline } from './form-registry';
import { StatusDot } from './status-badge';

interface FormGridProps extends React.ComponentProps<'div'> {
  /** Columns once the grid is wide enough; a narrow one is a single column. */
  columns?: 1 | 2 | 3;
}

/** Fields with labels on top, side by side where there is room. */
function FormGrid({ columns = 2, className, children, ...props }: FormGridProps) {
  return (
    <div data-slot="form-grid" className={cn('@container/form-grid min-w-0', className)} {...props}>
      <div
        className={cn(
          'grid gap-x-4 gap-y-5',
          columns === 2 && '@md/form-grid:grid-cols-2',
          columns === 3 && '@md/form-grid:grid-cols-2 @2xl/form-grid:grid-cols-3',
        )}
      >
        {children}
      </div>
    </div>
  );
}

interface FormGridItemProps extends React.ComponentProps<'div'> {
  /** `full` spans every column, for a field that needs the whole width. */
  span?: 'auto' | 'full';
}

function FormGridItem({ span = 'auto', className, ...props }: FormGridItemProps) {
  return (
    <div
      data-slot="form-grid-item"
      className={cn('min-w-0', span === 'full' && 'col-span-full', className)}
      {...props}
    />
  );
}

/** Follows the section in view, so the outline can mark where the reader is. */
function useActiveSection(ids: readonly string[]): string | undefined {
  const [active, setActive] = useState<string>();
  const key = ids.join(' ');
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || key === '') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible) setActive(visible.target.id);
      },
      // A band in the upper part of the viewport: the section crossing it is the one being read.
      { rootMargin: '-15% 0px -70% 0px' },
    );
    for (const id of key.split(' ')) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [key]);
  return active;
}

interface SectionOutlineProps extends React.ComponentProps<'nav'> {
  /** Fewer sections than this and the outline is not worth its space. */
  minSections?: number;
}

/**
 * Links to the sections of the `FormLayout` around it, with a mark on those that hold an error.
 * A sticky rail beside the form on wide screens, a scrolling row of links above it otherwise.
 */
function SectionOutline({ minSections = 3, className, ...props }: SectionOutlineProps) {
  const entries = useOutline()?.entries ?? [];
  const active = useActiveSection(entries.map((entry) => entry.id));
  if (entries.length < minSections) return null;
  return (
    <nav
      aria-label="Sections"
      data-slot="section-outline"
      className={cn(
        'min-w-0 xl:sticky xl:top-[calc(var(--oak-header-height)+1.5rem)] xl:order-last xl:self-start',
        className,
      )}
      {...props}
    >
      <ul className="flex gap-x-4 overflow-x-auto text-sm xl:block xl:border-l">
        {entries.map((entry) => (
          <li key={entry.id} className="shrink-0">
            <a
              href={`#${entry.id}`}
              aria-current={active === entry.id ? 'location' : undefined}
              onClick={(event) => {
                event.preventDefault();
                document
                  .getElementById(entry.id)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={cn(
                // The ring is drawn inside: the row scrolls sideways below `xl` and would clip it.
                'flex items-center gap-2 rounded-sm py-1 whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-[current=location]:font-medium aria-[current=location]:text-foreground max-xl:px-1 xl:rounded-l-none',
                focusRingInsetClassName,
                'xl:-ml-px xl:justify-between xl:border-l-2 xl:border-transparent xl:py-0.5 xl:pr-2 xl:pl-3 xl:whitespace-normal xl:hover:border-border xl:aria-[current=location]:border-primary',
              )}
            >
              {entry.title}
              {entry.invalid ? (
                <span role="img" aria-label="has errors" className="inline-flex">
                  <StatusDot tone="destructive" />
                </span>
              ) : null}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface FormLayoutProps extends React.ComponentProps<'div'> {
  /** `auto` shows the outline from three sections on; `false` never shows it. */
  outline?: 'auto' | false;
}

/**
 * The frame of a settings page or long form: the sections in one column and, when there are
 * enough of them, an outline to jump between them.
 */
function FormLayout({ outline = 'auto', className, children, ...props }: FormLayoutProps) {
  return (
    <OutlineProvider>
      <div
        data-slot="form-layout"
        className={cn(
          // The rail's column exists only while the outline renders: with fewer sections than it
          // asks for, an empty column would stop the form short of the save bar's right edge.
          'grid min-w-0 items-start gap-6 xl:has-[>[data-slot=section-outline]]:grid-cols-[minmax(0,1fr)_11rem]',
          className,
        )}
        {...props}
      >
        {outline === false ? null : <SectionOutline />}
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
      </div>
    </OutlineProvider>
  );
}

export { FormGrid, FormGridItem, FormLayout, SectionOutline };
export type { FormGridItemProps, FormGridProps, FormLayoutProps, SectionOutlineProps };
