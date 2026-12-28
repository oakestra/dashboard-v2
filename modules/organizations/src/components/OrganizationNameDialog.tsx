import { ROOT_ORGANIZATION_NAME, type Organization } from '@oakestra/api';
import { FormDialog, TextField, useSchemaForm } from '@oakestra/ui/form';
import type { UseMutationResult } from '@tanstack/react-query';
import { useMemo, type ReactNode } from 'react';
import { z } from 'zod';

/**
 * People log in with the organization's name and the backend takes the first match without
 * enforcing that names are unique, so a second organization of that name could never be entered.
 * The root organization is recognized by name alone: another one called that would be locked.
 */
function nameSchema(others: readonly Organization[]) {
  const taken = new Set(others.map((organization) => organization.name.trim().toLowerCase()));
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, 'Enter a name')
      .refine((name) => name.toLowerCase() !== ROOT_ORGANIZATION_NAME, {
        error: `"${ROOT_ORGANIZATION_NAME}" is reserved for the default organization`,
        abort: true,
      })
      .refine((name) => !taken.has(name.toLowerCase()), {
        error: 'An organization with this name already exists',
      }),
  });
}

interface OrganizationNameDialogProps {
  title: string;
  description: ReactNode;
  initialName?: string;
  /** Every organization but the one being renamed; their names are taken. */
  others: readonly Organization[];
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
  others,
  submitLabel,
  pendingLabel,
  mutation,
  onClose,
}: OrganizationNameDialogProps) {
  const schema = useMemo(() => nameSchema(others), [others]);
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
