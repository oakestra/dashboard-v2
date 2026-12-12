import { FormDialog, TextField, useSchemaForm } from '@oakestra/ui/form';
import type { UseMutationResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { z } from 'zod';

const schema = z.object({ name: z.string().trim().min(1, 'Enter a name') });

interface OrganizationNameDialogProps {
  title: string;
  description: ReactNode;
  initialName?: string;
  submitLabel: string;
  pendingLabel: string;
  /** Called with the trimmed name. */
  mutation: UseMutationResult<unknown, Error, string>;
  onClose: () => void;
}

/**
 * Name form for creating and renaming organizations. Mount it only while open, so the field
 * always starts from `initialName`.
 */
export function OrganizationNameDialog({
  title,
  description,
  initialName = '',
  submitLabel,
  pendingLabel,
  mutation,
  onClose,
}: OrganizationNameDialogProps) {
  const form = useSchemaForm({
    schema,
    defaultValues: { name: initialName },
    onSubmit: ({ name }) => mutation.mutateAsync(name),
    onSaved: onClose,
  });

  return (
    <FormDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      form={form}
      title={title}
      description={description}
      submitLabel={submitLabel}
      pendingLabel={pendingLabel}
      errorTitle="Could not save the organization"
    >
      <TextField name="name" label="Name" autoComplete="off" />
    </FormDialog>
  );
}
