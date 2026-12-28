import { useEffect, useRef, useState } from 'react';
import type * as React from 'react';
import { focusRingInsetClassName } from '../lib/recipes';
import { scrollParent } from '../lib/scroll-parent';
import { cn } from '../lib/utils';
import { OutlineProvider, useOutline } from './form-registry';
import { revealSections } from './form-section-reveal';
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

/** Events of a user scrolling. Scrolling from code fires none of these. */
const USER_INPUT = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;

/**
 * Follows the section being read, so the outline can mark where the reader is. A section picked in
 * the outline stays marked until the user moves on, since a short one near the end of the page may
 * never reach the reading position.
 */
function useActiveSection(ids: readonly string[]) {
  const [active, setActive] = useState<string>();
  const picked = useRef(false);
  const key = ids.join(' ');
  useEffect(() => {
    if (key === '') return;
    let frame = 0;
    const update = () => {
      frame = 0;
      if (picked.current) return;
      const sections = key.split(' ').flatMap((id) => document.getElementById(id) ?? []);
      const [first] = sections;
      if (!first) return;
      const scroller = scrollParent(first);
      const { scrollTop, scrollHeight, clientHeight } = scroller ?? document.documentElement;
      const scrollable = scrollHeight > clientHeight + 1;
      if (scrollable && scrollTop + clientHeight >= scrollHeight - 1) {
        setActive(sections.at(-1)?.id);
        return;
      }
      const line = (scroller?.getBoundingClientRect().top ?? 0) + clientHeight * 0.2;
      const reached = sections.filter((section) => section.getBoundingClientRect().top <= line);
      setActive((reached.at(-1) ?? first).id);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const release = () => {
      picked.current = false;
    };
    schedule();
    // Capturing, because scroll events of the panel do not bubble.
    document.addEventListener('scroll', schedule, { capture: true, passive: true });
    for (const type of USER_INPUT) {
      document.addEventListener(type, release, { capture: true, passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('scroll', schedule, { capture: true });
      for (const type of USER_INPUT) document.removeEventListener(type, release, { capture: true });
    };
  }, [key]);
  const pick = (id: string) => {
    picked.current = true;
    setActive(id);
  };
  return { active, pick };
}

/** Opens a section, scrolls to it and puts the focus on its heading. */
function goToSection(id: string) {
  const section = document.getElementById(id);
  if (!section) return;
  revealSections([section]);
  section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const heading = document.getElementById(`${id}-title`);
  const toggle = heading?.querySelector<HTMLElement>('button[aria-expanded]');
  (toggle ?? heading)?.focus({ preventScroll: true });
}

interface SectionOutlineProps extends React.ComponentProps<'nav'> {
  /** Fewer sections than this and the outline is not worth its space. */
  minSections?: number;
}

/**
 * Links to the sections of the `FormLayout` around it, with a mark on those that hold an error. A
 * link opens a closed section and moves the focus to its heading.
 * A sticky rail beside the form on wide screens, a scrolling row of links above it otherwise.
 */
function SectionOutline({ minSections = 3, className, ...props }: SectionOutlineProps) {
  const entries = useOutline()?.entries ?? [];
  const { active, pick } = useActiveSection(entries.map((entry) => entry.id));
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
                pick(entry.id);
                goToSection(entry.id);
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
