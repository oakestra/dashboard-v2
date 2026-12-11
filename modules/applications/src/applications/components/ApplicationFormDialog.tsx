import type { Application } from '@oakestra/api';
import { FormDialog, TextField, TextareaField, useSchemaForm } from '@oakestra/ui/form';
import { useMemo } from 'react';

import { useCreateApplication, useUpdateApplication } from '../mutations';
import { applicationFormSchema, type ApplicationFormInput } from '../schema';

const EMPTY: ApplicationFormInput = {
  application_name: '',
  application_namespace: 'default',
  application_desc: '',
};

interface ApplicationFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edits this application; creates a new one when omitted. */
  application?: Application;
  /** Gets the created application when creating (undefined when the response did not include it). */
  onSaved?: (application?: Application) => void;
}

export function ApplicationFormDialog({
  open,
  onOpenChange,
  application,
  onSaved,
}: ApplicationFormDialogProps) {
  const create = useCreateApplication();
  const update = useUpdateApplication(application?._id ?? '');
  const saved = useMemo<ApplicationFormInput | undefined>(
    () =>
      application && {
        application_name: application.application_name,
        application_namespace: application.application_namespace,
        application_desc: application.application_desc,
      },
    [application],
  );
  const form = useSchemaForm({
    schema: applicationFormSchema,
    values: saved,
    defaultValues: EMPTY,
    onSubmit: async (values): Promise<Application | undefined> => {
      if (!application) return create.mutateAsync(values);
      await update.mutateAsync(values);
      return undefined;
    },
    onSaved: (_values, created) => {
      onOpenChange(false);
      onSaved?.(created);
    },
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      title={application ? 'Edit application' : 'New application'}
      description="An application groups services under a name and a namespace. Both take letters and digits, up to 32 characters."
      submitLabel={application ? 'Save changes' : 'Create application'}
      pendingLabel={application ? 'Saving...' : 'Creating...'}
      errorTitle={
        application ? 'Could not save the application' : 'Could not create the application'
      }
    >
      <TextField name="application_name" label="Name" autoComplete="off" />
      <TextField name="application_namespace" label="Namespace" autoComplete="off" />
      <TextareaField name="application_desc" label="Description" rows={3} />
    </FormDialog>
  );
}
