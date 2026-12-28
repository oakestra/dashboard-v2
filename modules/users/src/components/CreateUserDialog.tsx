import {
  Button,
  CopyableValue,
  Fact,
  FactList,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  OneTimeSecretDialog,
  downloadText,
  formatLegacyDate,
} from '@oakestra/ui';
import { FormDialog, TextField, useSchemaForm } from '@oakestra/ui/form';
import { DicesIcon, DownloadIcon } from 'lucide-react';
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
      <OneTimeSecretDialog
        open={open && created !== null}
        onClose={closeCredentials}
        title={`User ${created?.username} created`}
        description="Hand these credentials to the new user."
        label="Password"
        value={created?.password ?? ''}
      >
        {created ? (
          <>
            <FactList className="items-center">
              <Fact label="Username">
                <CopyableValue value={created.username} label="Copy username" />
              </Fact>
              <Fact label="Email">
                <CopyableValue value={created.email} label="Copy email" />
              </Fact>
            </FactList>
            <Button
              variant="outline"
              onClick={() =>
                downloadText(`oakestra-${created.username}.txt`, formatCredentials(created))
              }
            >
              <DownloadIcon aria-hidden />
              Download credentials
            </Button>
          </>
        ) : null}
      </OneTimeSecretDialog>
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
          <RoleSelect value={field.value} onValueChange={field.onChange} />
          <FieldError errors={[fieldState.error]} />
        </div>
      )}
    />
  );
}
