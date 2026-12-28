import * as React from 'react';
import { plural } from '../lib/format';
import { scrollParent } from '../lib/scroll-parent';
import { cn } from '../lib/utils';
import { Alert, AlertDescription, AlertTitle } from './alert';
import { Button } from './button';

interface SubmitButtonProps extends React.ComponentProps<typeof Button> {
  /** The request is in flight: disables the button and shows `pendingLabel`. */
  pending?: boolean;
  pendingLabel?: string;
}

/** The primary button of a form. Submits by default. */
function SubmitButton({
  pending = false,
  pendingLabel = 'Saving...',
  type = 'submit',
  disabled,
  children,
  ...props
}: SubmitButtonProps) {
  return (
    <Button type={type} disabled={disabled} pending={pending} {...props}>
      {pending ? pendingLabel : children}
    </Button>
  );
}

interface SaveBarProps extends React.ComponentProps<'div'> {
  /**
   * Number of changed fields. Given, the bar says how many changes are unsaved and saving is
   * off while there are none. Leave it out for a form that creates something.
   */
  dirtyCount?: number;
  /** Invalid fields after a failed submit; replaces the status with a way to reach them. */
  errorCount?: number;
  /** Scrolls to the first invalid field. */
  onShowErrors?: () => void;
  pending?: boolean;
  /** Puts the saved values back. Shown as "Discard". */
  onDiscard?: () => void;
  /** Leaves the form without saving, for create and edit pages. */
  cancel?: { onClick: () => void; label?: string };
  submitLabel?: string;
  pendingLabel?: string;
  /** Secondary buttons left of Discard, such as "Download". */
  extraActions?: React.ReactNode;
  /** What to say on the left when nothing else needs saying. */
  status?: React.ReactNode;
}

/**
 * The bar a settings page or long form saves with. It stays at the bottom of the viewport, so the
 * state of the draft and the way to save or drop it are in view however long or short the form is.
 */
function SaveBar({
  dirtyCount,
  errorCount = 0,
  onShowErrors,
  pending = false,
  onDiscard,
  cancel,
  submitLabel = 'Save changes',
  pendingLabel = 'Saving...',
  extraActions,
  status,
  className,
  style,
  ref: forwardedRef,
  ...props
}: SaveBarProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const offset = useBottomOffset(ref);
  usePublishedHeight(ref);
  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      ref.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef],
  );
  const clean = dirtyCount === 0;
  const message = pending
    ? pendingLabel
    : dirtyCount === undefined
      ? status
      : clean
        ? (status ?? 'No unsaved changes')
        : `${plural(dirtyCount, 'unsaved change')}`;
  return (
    <div
      ref={setRef}
      data-slot="save-bar"
      style={offset > 0 ? { marginTop: offset, ...style } : style}
      className={cn(
        'sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t bg-background/95 py-3 backdrop-blur',
        className,
      )}
      {...props}
    >
      <div aria-live="polite" className="min-w-0 text-sm text-muted-foreground">
        {errorCount > 0 && !pending ? (
          <button
            type="button"
            className="cursor-pointer font-medium text-destructive hover:underline"
            onClick={onShowErrors}
          >
            {plural(errorCount, 'field needs', 'fields need')} attention
          </button>
        ) : (
          <span className="block truncate">{message}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {extraActions}
        {cancel ? (
          <Button type="button" variant="outline" disabled={pending} onClick={cancel.onClick}>
            {cancel.label ?? 'Cancel'}
          </Button>
        ) : null}
        {onDiscard ? (
          <Button type="button" variant="outline" disabled={pending || clean} onClick={onDiscard}>
            Discard
          </Button>
        ) : null}
        <SubmitButton pending={pending} pendingLabel={pendingLabel} disabled={clean}>
          {submitLabel}
        </SubmitButton>
      </div>
    </div>
  );
}

/**
 * Publishes the bar's height as `--oak-bottom-bar` on the root element, for what floats above the
 * page's bottom edge (toasts) and would otherwise cover the buttons.
 */
function usePublishedHeight(ref: React.RefObject<HTMLDivElement | null>) {
  React.useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty('--oak-bottom-bar', `${bar.offsetHeight}px`);
    publish();
    // The buttons wrap below the status on a narrow screen.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish);
    observer?.observe(bar, { box: 'border-box' });
    return () => {
      observer?.disconnect();
      root.style.removeProperty('--oak-bottom-bar');
    };
  }, [ref]);
}

/**
 * Sticky never moves the bar below its normal spot, so on a short form it sits right under the
 * last section, halfway up a tall window. The returned top margin pushes it down to the bottom
 * of the panel. We measure the parent because sticky shifts the bar's own rect, which only
 * works while the bar is the parent's last child (true for both form layouts).
 */
function useBottomOffset(ref: React.RefObject<HTMLDivElement | null>) {
  const [offset, setOffset] = React.useState(0);
  React.useLayoutEffect(() => {
    const bar = ref.current;
    const parent = bar?.parentElement;
    if (!bar || !parent || typeof ResizeObserver === 'undefined') return;
    // Below md the window scrolls instead of the panel.
    const scroller = scrollParent(bar);
    let frame = 0;
    const measure = () => {
      frame = 0;
      // Hidden tab, or jsdom without layout.
      if (bar.offsetParent === null || parent.getBoundingClientRect().height === 0) return;
      const current = parseFloat(bar.style.marginTop) || 0;
      const viewTop = scroller ? scroller.getBoundingClientRect().top : 0;
      const viewHeight = scroller ? scroller.clientHeight : window.innerHeight;
      const style = getComputedStyle(parent);
      const naturalBottom =
        parent.getBoundingClientRect().bottom -
        parseFloat(style.paddingBottom) -
        parseFloat(style.borderBottomWidth);
      // Padding below the form, in the shell that's the page gutter.
      let below = 0;
      for (
        let node: HTMLElement | null = parent;
        node && node !== scroller;
        node = node.parentElement
      ) {
        if (node === parent) continue;
        const nodeStyle = getComputedStyle(node);
        below += parseFloat(nodeStyle.paddingBottom) + parseFloat(nodeStyle.borderBottomWidth);
      }
      if (scroller) below += parseFloat(getComputedStyle(scroller).paddingBottom);
      const scrolled = scroller ? 0 : window.scrollY;
      const target = viewTop + viewHeight - below - scrolled;
      const next = Math.max(0, Math.floor(current + target - naturalBottom));
      setOffset((previous) => (Math.abs(previous - next) < 1 ? previous : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(schedule);
    // Watch the page too: an alert above the form moves it without resizing it.
    observer.observe(parent.closest('[data-slot=page]') ?? parent);
    observer.observe(scroller ?? document.documentElement);
    window.addEventListener('resize', schedule);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref]);
  return offset;
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'Something went wrong.';
}

interface FormAlertProps extends Omit<React.ComponentProps<typeof Alert>, 'title'> {
  /** Says what failed: "Could not save the settings". */
  title: React.ReactNode;
  /** The failure; its message is shown. Or pass the text as children. */
  error?: unknown;
}

/**
 * A failure that belongs to the whole form, not to one field. Focusable, so the form can move
 * focus here when a submit fails without a field to point at.
 */
function FormAlert({ title, error, children, ...props }: FormAlertProps) {
  return (
    <Alert variant="destructive" tabIndex={-1} data-slot="form-alert" {...props}>
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{children ?? <p>{messageOf(error)}</p>}</AlertDescription>
    </Alert>
  );
}

export { FormAlert, SaveBar, SubmitButton };
export type { FormAlertProps, SaveBarProps, SubmitButtonProps };
