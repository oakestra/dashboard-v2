import { LoaderCircleIcon } from 'lucide-react';
import type * as React from 'react';
import { plural } from '../lib/format';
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
    <Button type={type} disabled={disabled || pending} {...props}>
      {pending ? (
        <>
          <LoaderCircleIcon aria-hidden className="animate-spin motion-reduce:animate-none" />
          {pendingLabel}
        </>
      ) : (
        children
      )}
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
 * state of the draft and the way to save or drop it are in view however long the form is.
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
  ...props
}: SaveBarProps) {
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
      data-slot="save-bar"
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
