import { useSearchParam } from '@oakestra/dashboard-sdk';
import { Button } from '@oakestra/ui';
import { FormDialog, PasswordField, useSchemaForm } from '@oakestra/ui/form';
import { z } from 'zod';

import { useChangePassword } from '../api/mutations';

const schema = z
  .object({
    oldPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(8, 'Use at least 8 characters'),
    confirm: z.string(),
  })
  .refine((values) => values.newPassword === values.confirm, {
    message: 'The passwords do not match',
    path: ['confirm'],
  })
  .refine((values) => values.newPassword !== values.oldPassword, {
    message: 'Choose a password different from the current one',
    path: ['newPassword'],
  });

type FormValues = z.input<typeof schema>;
const EMPTY: FormValues = { oldPassword: '', newPassword: '', confirm: '' };

export function ChangePasswordDialog({ username }: { username: string }) {
  // In the URL so the command palette can open it.
  const [open, setOpen] = useSearchParam('password');
  const change = useChangePassword(username);
  const form = useSchemaForm({
    schema,
    defaultValues: EMPTY,
    onSubmit: ({ oldPassword, newPassword }) => change.mutateAsync({ oldPassword, newPassword }),
    onSaved: () => setOpen(''),
  });

  return (
    <>
      <Button variant="outline" onClick={() => setOpen('1')}>
        Change password
      </Button>
      <FormDialog
        open={open === '1'}
        onOpenChange={(next) => setOpen(next ? '1' : '')}
        form={form}
        title="Change password"
        description="You stay logged in on this device."
        submitLabel="Change password"
        errorTitle="Could not change the password"
      >
        <PasswordField
          name="oldPassword"
          label="Current password"
          autoComplete="current-password"
        />
        <PasswordField name="newPassword" label="New password" autoComplete="new-password" />
        <PasswordField name="confirm" label="Repeat the new password" autoComplete="new-password" />
      </FormDialog>
    </>
  );
}
