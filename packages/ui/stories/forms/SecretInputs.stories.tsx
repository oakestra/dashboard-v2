import type { Meta, StoryObj } from '@storybook/react-vite';
import { useId } from 'react';

import { Field, FieldDescription, FieldLabel, PasswordInput, SecretInput } from '../../src';

function Examples() {
  const passwordId = useId();
  const tokenId = useId();
  return (
    <div className="flex w-96 max-w-full flex-col gap-6">
      <Field>
        <FieldLabel htmlFor={passwordId}>Password</FieldLabel>
        <PasswordInput id={passwordId} defaultValue="correct horse" />
        <FieldDescription>Your own login. Password managers may fill it.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor={tokenId}>Registry token</FieldLabel>
        <SecretInput id={tokenId} defaultValue="ghp_4f9c2a71d0e84b5c" />
        <FieldDescription>
          A token of a workload. Browsers and password managers are asked to leave it alone.
        </FieldDescription>
      </Field>
    </div>
  );
}

const meta = {
  title: 'Forms/Secret inputs',
  component: Examples,
} satisfies Meta<typeof Examples>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Both mask the value with a toggle to show it. Use `PasswordInput` for the signed-in person's own password and `SecretInput` for everything else. */
export const Default: Story = {};
