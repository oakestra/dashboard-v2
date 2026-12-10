import { Button } from '@oakestra/ui';
import { Form, TextField, useSchemaForm } from '@oakestra/ui/form';
import { z } from 'zod';

import { useUpdateEmail } from '../api/mutations';

const schema = z.object({ email: z.email('Enter a valid email address') });

/** Inline email editor. Only rendered for admins: the backend refuses everybody else. */
export function EmailField({ username, email }: { username: string; email: string }) {
  const update = useUpdateEmail(username);
  const form = useSchemaForm({
    schema,
    // `values` instead of `defaultValues`: the form follows the server value after a refetch.
    values: { email },
    onSubmit: ({ email: next }) => update.mutateAsync(next),
  });

  return (
    <Form form={form} guard={false} className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <div className="flex-1">
        <TextField
          name="email"
          label={<span className="sr-only">Email address</span>}
          type="email"
          autoComplete="email"
          placeholder="name@example.com"
        />
      </div>
      <Button type="submit" disabled={!form.formState.isDirty || form.formState.isSubmitting}>
        {form.formState.isSubmitting ? 'Saving...' : 'Save'}
      </Button>
    </Form>
  );
}
