import {
  Button,
  CopyButton,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Fact,
  FactList,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  OneTimeSecret,
  downloadText,
  formatLegacyDate,
} from '@oakestra/ui';
import { FormDialog, TextField, useSchemaForm } from '@oakestra/ui/form';
import { CircleCheckIcon, DicesIcon, DownloadIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';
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
  const secret = useRef<HTMLDivElement>(null);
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
        {/* The password is shown only once, so a stray click must not close this. */}
        <DialogContent
          dismissible={false}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            // Focus the copy button of the password.
            secret.current?.querySelector('button')?.focus();
          }}
        >
          {created ? (
            <div className="grid gap-4" data-testid="user-created">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <CircleCheckIcon aria-hidden className="text-success size-5" />
                  User {created.username} created
                </DialogTitle>
                <DialogDescription>Hand these credentials to the new user.</DialogDescription>
              </DialogHeader>
              <FactList labelWidth="auto" className="items-center">
                <Fact label="Username">
                  <CredentialValue label="username" value={created.username} />
                </Fact>
                <Fact label="Email">
                  <CredentialValue label="email" value={created.email} />
                </Fact>
              </FactList>
              <OneTimeSecret ref={secret} label="Password" value={created.password} />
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
          <RoleSelect value={field.value} onValueChange={field.onChange} />
          <FieldError errors={[fieldState.error]} />
        </div>
      )}
    />
  );
}

function CredentialValue({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1">
      <span className="truncate">{value}</span>
      <CopyButton value={value} label={`Copy ${label}`} size="icon-xs" />
    </span>
  );
}
