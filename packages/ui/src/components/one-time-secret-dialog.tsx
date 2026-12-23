import { memo } from 'react';
import type * as React from 'react';
import { Button } from './button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './dialog';
import { OneTimeSecret } from './secret-input';

interface OneTimeSecretDialogProps {
  open: boolean;
  /** Done or the close button. Drop the secret here, it cannot be shown again. */
  onClose: () => void;
  /** What happened: "API key laptop created". */
  title: React.ReactNode;
  /** What to do with it: "Paste it into the client's configuration." */
  description: React.ReactNode;
  /** What the value is: "API key". */
  label: string;
  value: string;
  /** Below the secret: instructions, a command, more facts. */
  children?: React.ReactNode;
  doneLabel?: string;
}

/**
 * The dialog after a create dialog that made a secret. Escape and a click beside it do not close
 * it, because the secret would be lost.
 */
function OneTimeSecretDialog({ open, onClose, ...content }: OneTimeSecretDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent dismissible={false}>
        <SecretContent open={open} onClose={onClose} {...content} />
      </DialogContent>
    </Dialog>
  );
}

const SecretContent = memo(
  function SecretContent({
    onClose,
    title,
    description,
    label,
    value,
    children,
    doneLabel = 'Done',
  }: OneTimeSecretDialogProps) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <OneTimeSecret label={label} value={value} />
          {children}
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>{doneLabel}</Button>
        </DialogFooter>
      </>
    );
  },
  // Callers drop the secret when they close, and the dialog still fades out for a moment. Keep
  // what it showed until then.
  (_, next) => !next.open,
);

export { OneTimeSecretDialog };
export type { OneTimeSecretDialogProps };
