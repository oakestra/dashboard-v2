import { ChevronDownIcon } from 'lucide-react';
import { createContext, useContext, useId, useLayoutEffect, useState } from 'react';
import type * as React from 'react';
import { HeadingLevelProvider, useHeadingLevel } from '../lib/heading-level';
import { cn } from '../lib/utils';
import {
  SectionStatusContext,
  useFieldStatus,
  useOutline,
  useSectionStatus,
} from './form-registry';

/** True inside a FormSection: a nested one drops its frame and stays out of the outline. */
const NestedContext = createContext(false);

interface FormSectionProps extends Omit<React.ComponentProps<'section'>, 'title'> {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons aligned right of the title. Not available on a collapsible section. */
  actions?: React.ReactNode;
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /**
   * `card` frames the section (pages). `plain` is a heading over the content, for dialogs and for
   * a section inside another one, which gets it by default.
   */
  variant?: 'card' | 'plain';
  /**
   * `rows`: `SettingRow`s separated by hairlines, label left and control right. `stack`: fields
   * below each other with labels on top, for `FormGrid` and free content.
   */
  layout?: 'rows' | 'stack';
  /** Hides the content behind the header until opened. For rarely used options. */
  collapsible?: boolean;
  defaultOpen?: boolean;
  /** What the closed section holds, in a few words: "Defaults", "2 constraints". */
  summary?: React.ReactNode;
  /** Marks the section as having an error when its fields do not report that themselves. */
  invalid?: boolean;
}

/**
 * A titled group of settings or form fields. A collapsible section opens by itself when something
 * inside it is invalid, because a failed submit must never point at a field nobody can see. Its
 * content stays mounted while closed, so those fields keep their values and validation.
 */
function FormSection({
  id: idProp,
  title,
  description,
  actions,
  headingLevel,
  variant: variantProp,
  layout = 'rows',
  collapsible = false,
  defaultOpen = false,
  summary,
  invalid: invalidProp = false,
  className,
  children,
  ...props
}: FormSectionProps) {
  const nested = useContext(NestedContext);
  const variant = variantProp ?? (nested ? 'plain' : 'card');
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const titleId = `${id}-title`;
  const contentId = `${id}-content`;
  const level = useHeadingLevel(headingLevel, 2);
  const Heading = `h${level}` as const;

  const { status, invalid: fieldsInvalid } = useSectionStatus();
  const invalid = invalidProp || fieldsInvalid;
  // A nested section counts as one field of its parent, so errors bubble up to the frame.
  useFieldStatus(id, { invalid });

  const outline = useOutline();
  const register = outline?.register;
  useLayoutEffect(() => {
    if (nested || !register) return;
    return register({ id, title, invalid });
  }, [nested, register, id, title, invalid]);

  const [open, setOpen] = useState(defaultOpen);
  // Adjusting state while rendering (instead of in an effect) avoids a flash of the closed panel.
  const [forcedOpen, setForcedOpen] = useState(false);
  if (collapsible && invalid && !forcedOpen) {
    setForcedOpen(true);
    setOpen(true);
  } else if (!invalid && forcedOpen) {
    setForcedOpen(false);
  }
  const shown = !collapsible || open;

  const card = variant === 'card';
  const headingClassName = card
    ? 'leading-snug font-semibold'
    : 'text-sm leading-snug font-semibold';
  const descriptionNode = description ? (
    <span className="block text-sm font-normal text-pretty text-muted-foreground">
      {description}
    </span>
  ) : null;

  return (
    <section
      id={id}
      data-slot="form-section"
      data-variant={variant}
      data-invalid={invalid || undefined}
      aria-labelledby={titleId}
      className={cn(
        // Clears the sticky header when the outline scrolls here.
        'min-w-0 scroll-mt-[calc(var(--oak-header-height)+1rem)]',
        card && 'rounded-lg border bg-card text-card-foreground shadow-xs',
        className,
      )}
      {...props}
    >
      {collapsible ? (
        <Heading id={titleId} className={headingClassName}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={contentId}
            onClick={() => setOpen((current) => !current)}
            className={cn(
              'flex w-full cursor-pointer items-center justify-between gap-3 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted/60',
              card ? 'rounded-lg px-5 py-4' : '-mx-2 w-[calc(100%+1rem)] rounded-md px-2 py-1.5',
              card && open && 'rounded-b-none',
            )}
          >
            <span className="min-w-0 space-y-1">
              <span className="block">{title}</span>
              {descriptionNode}
            </span>
            <span className="flex shrink-0 items-center gap-2 text-sm font-normal text-muted-foreground">
              {!open && summary ? <span>{summary}</span> : null}
              <ChevronDownIcon
                aria-hidden
                className={cn('size-4 text-muted-foreground/60', open && 'rotate-180')}
              />
            </span>
          </button>
        </Heading>
      ) : (
        <div
          className={cn(
            'flex flex-wrap items-start justify-between gap-x-3 gap-y-2',
            card && 'px-5 py-4',
          )}
        >
          <div className="min-w-0 space-y-1">
            <Heading id={titleId} className={headingClassName}>
              {title}
            </Heading>
            {descriptionNode}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      )}
      <div
        id={contentId}
        hidden={!shown}
        data-slot="form-section-content"
        data-layout={layout}
        className={cn(
          'min-w-0',
          layout === 'rows' && 'divide-y',
          layout === 'rows' && (card ? 'border-t *:px-5 *:py-4' : 'mt-2 border-y *:py-4'),
          layout === 'stack' && 'flex flex-col gap-5',
          layout === 'stack' && (card ? 'px-5 pb-5' : 'mt-3'),
        )}
      >
        <NestedContext.Provider value>
          <SectionStatusContext.Provider value={status}>
            <HeadingLevelProvider level={level}>{children}</HeadingLevelProvider>
          </SectionStatusContext.Provider>
        </NestedContext.Provider>
      </div>
    </section>
  );
}

export { FormSection };
export type { FormSectionProps };
