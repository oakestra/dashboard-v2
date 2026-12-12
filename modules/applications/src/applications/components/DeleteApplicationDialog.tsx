import type { Application } from '@oakestra/api';
import { ConfirmDialog, plural } from '@oakestra/ui';

import { useDeleteApplication } from '../mutations';

interface DeleteApplicationDialogProps {
  application: Application | null;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}

export function DeleteApplicationDialog({
  application,
  onOpenChange,
  onDeleted,
}: DeleteApplicationDialogProps) {
  const remove = useDeleteApplication();
  const count = application?.microservices.length ?? 0;
  return (
    <ConfirmDialog
      open={application !== null}
      onOpenChange={onOpenChange}
      title={`Delete ${application?.application_name ?? 'application'}?`}
      description={
        count > 0
          ? `This also deletes its ${plural(count, 'service')} and stops all running instances. This cannot be undone.`
          : 'This cannot be undone.'
      }
      confirmLabel="Delete application"
      destructive
      pending={remove.isPending}
      onConfirm={() => {
        if (!application) return;
        remove.mutate(
          { id: application._id, name: application.application_name },
          {
            // The failure toast comes from the mutation; the dialog closes either way.
            onSuccess: () => onDeleted?.(),
            onSettled: () => onOpenChange(false),
          },
        );
      }}
    />
  );
}
