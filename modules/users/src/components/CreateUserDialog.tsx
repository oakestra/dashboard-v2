import {
  Alert,
  AlertDescription,
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  downloadText,
  formatLegacyDate,
} from '@oakestra/ui';
import { FormDialog, TextField, useSchemaForm } from '@oakestra/ui/form';
import { CircleCheckIcon, DicesIcon, DownloadIcon, TriangleAlertIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { Controller, useController, useFormContext } from 'react-hook-form';
import { z } from 'zod';

import { useCreateUser } from '../api/mutations';
import { formatCredentials, generatePassword, type Credentials } from '../credentials';
import { RoleSelect } from './RoleSelect';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a username'),
  email: z.email('Enter a valid email address'),
  password: z.string().min(8, 'Use at least 8 characters'),
  roles: z.array(z.string()).min(1, 'Select at least one role'),
});

type FormValues = z.input<typeof schema>;
const EMPTY: FormValues = { name: '', email: '', password: '', roles: [] };

interface CreateUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateUserDialog({ open, onOpenChange }: CreateUserDialogProps) {
  const create = useCreateUser();
  const [created, setCreated] = useState<Credentials | null>(null);
  const form = useSchemaForm({
    schema,
    defaultValues: EMPTY,
    onSubmit: async (values) => {
      await create.mutateAsync({ ...values, created_at: formatLegacyDate(new Date()) });
      // The password is only known here; the credentials view is the one chance to hand it over.
      setCreated({
        username: values.name,
        email: values.email,
        password: values.password,
        dashboardUrl: window.location.origin,
      });
    },
  });

  const closeCredentials = () => {
    setCreated(null);
    onOpenChange(false);
  };

  return (
    <>
      <FormDialog
        open={open && created === null}
        onOpenChange={onOpenChange}
        form={form}
        title="Create user"
        description="The user is added to your current organization."
        submitLabel="Create user"
        pendingLabel="Creating..."
        errorTitle="Could not create the user"
      >
        <TextField name="name" label="Username" autoComplete="off" />
        <TextField
          name="email"
          label="Email address"
          type="email"
          autoComplete="off"
          placeholder="name@example.com"
        />
        <PasswordWithGenerator />
        <RolesField />
      </FormDialog>
      <Dialog open={open && created !== null} onOpenChange={(next) => !next && closeCredentials()}>
        <DialogContent>
          {created ? (
            <div className="grid gap-4" data-testid="user-created">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <CircleCheckIcon aria-hidden className="text-success size-5" />
                  User {created.username} created
                </DialogTitle>
                <DialogDescription>Hand these credentials to the new user.</DialogDescription>
              </DialogHeader>
              <Alert variant="warning">
                <TriangleAlertIcon aria-hidden />
                <AlertDescription>
                  Copy or download the password now. It is not shown again.
                </AlertDescription>
              </Alert>
              <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
                <CredentialRow label="Username" value={created.username} />
                <CredentialRow label="Email" value={created.email} />
                <CredentialRow label="Password" value={created.password} mono />
              </dl>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() =>
                    downloadText(`oakestra-${created.username}.txt`, formatCredentials(created))
                  }
                >
                  <DownloadIcon aria-hidden />
                  Download credentials
                </Button>
                <Button onClick={closeCredentials}>Done</Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** A plain-text password with a generator: no bound field has a button beside its input. */
function PasswordWithGenerator() {
  const id = useId();
  const { control, setValue } = useFormContext<FormValues>();
  const { field, fieldState } = useController({ name: 'password', control });
  return (
    <Field data-invalid={fieldState.invalid} className="gap-1.5">
      <FieldLabel htmlFor={id}>Password</FieldLabel>
      <div className="flex gap-2">
        <Input
          {...field}
          id={id}
          autoComplete="new-password"
          className="font-mono"
          aria-invalid={fieldState.invalid || undefined}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => setValue('password', generatePassword(), { shouldValidate: true })}
        >
          <DicesIcon aria-hidden />
          Generate
        </Button>
      </div>
      <FieldDescription>Shown in plain text so you can pass it on.</FieldDescription>
      <FieldError errors={[fieldState.error]} />
    </Field>
  );
}

function RolesField() {
  const { control } = useFormContext<FormValues>();
  return (
    <Controller
      control={control}
      name="roles"
      render={({ field, fieldState }) => (
        <div className="grid gap-2">
          <RoleSelect value={field.value} onChange={field.onChange} />
          <FieldError errors={[fieldState.error]} />
        </div>
      )}
    />
  );
}

function CredentialRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="bg-muted/50 flex min-w-0 items-center justify-between gap-2 rounded-md border py-1 pr-1 pl-3">
        <span className={mono ? 'truncate font-mono' : 'truncate'}>{value}</span>
        <CopyButton value={value} label={`Copy ${label.toLowerCase()}`} />
      </dd>
    </>
  );
}
