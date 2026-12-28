import { Button } from '@oakestra/ui';
import { FormDialog, TextField, useSchemaForm } from '@oakestra/ui/form';
import { useState } from 'react';
import { z } from 'zod';

import { useUpdateEmail } from '../api/mutations';

const schema = z.object({ email: z.email('Enter a valid email address') });

/** Only rendered for admins: the backend refuses everybody else. */
export function ChangeEmailDialog({ username, email }: { username: string; email: string }) {
  const [open, setOpen] = useState(false);
  const update = useUpdateEmail(username);
  const form = useSchemaForm({
    schema,
    // `values` instead of `defaultValues`: the form follows the server value after a refetch.
    values: { email },
    onSubmit: ({ email: next }) => update.mutateAsync(next),
    onSaved: () => setOpen(false),
  });

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Change email
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        form={form}
        title="Change email"
        submitLabel="Change email"
        errorTitle="Could not update the email address"
      >
        <TextField
          name="email"
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
        />
      </FormDialog>
    </>
  );
}
