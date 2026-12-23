import type * as React from 'react';
import { useLastWhileOpen } from '../lib/use-last-while-open';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './alert-dialog';
import { Alert, AlertDescription } from './alert';
import { Button } from './button';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive (deletes, undeploys). */
  destructive?: boolean;
  /** Disables both buttons and keeps the dialog open while the action runs. */
  pending?: boolean;
  /** Label of the confirm button while `pending`, such as "Deleting...". */
  pendingLabel?: string;
  /**
   * Why the action failed. For callers that keep the dialog open on failure so the user can read
   * the reason and retry, instead of closing it and toasting.
   */
  error?: React.ReactNode;
  onConfirm: () => void;
}

function ConfirmDialog({ open, onOpenChange, onConfirm, ...content }: ConfirmDialogProps) {
  const {
    title,
    description,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    destructive = false,
    pending = false,
    pendingLabel = 'Working...',
    error,
  } = useLastWhileOpen(open, content);
  return (
    <AlertDialog
      open={open}
      // Radix closes on Escape and outside clicks; swallow that while the request is in flight.
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
          {/* A plain Button, not AlertDialogAction: the latter closes the dialog on click, but the
              caller decides when to close (after the mutation settles). */}
          <Button
            variant={destructive ? 'destructive' : 'default'}
            pending={pending}
            // The button can still be hit while the dialog fades out.
            onClick={open ? onConfirm : undefined}
          >
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export { ConfirmDialog };
export type { ConfirmDialogProps };
