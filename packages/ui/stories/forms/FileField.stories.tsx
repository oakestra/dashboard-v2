import type { Meta, StoryObj } from '@storybook/react-vite';
import { z } from 'zod';

import { FileField, Form, FormSaveBar, useSchemaForm } from '../../src/form';

const schema = z.object({
  key: z
    .file()
    .nullable()
    .transform((file, ctx) => {
      if (file) return file;
      ctx.addIssue('Choose the key file.');
      return z.NEVER;
    }),
});

function KeyForm({ initial = null, disabled }: { initial?: File | null; disabled?: boolean }) {
  const form = useSchemaForm({ schema, defaultValues: { key: initial }, onSubmit: () => {} });
  return (
    <Form form={form} guard={false} className="flex max-w-96 flex-col gap-5">
      <FileField
        name="key"
        label="Private key"
        description="The key file GitHub gave you when you created the app."
        accept=".pem,.key"
        maxBytes={64 * 1024}
        disabled={disabled}
      />
      <FormSaveBar mode="create" submitLabel="Add key" />
    </Form>
  );
}

const meta = {
  title: 'Forms/FileField',
  component: KeyForm,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof KeyForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Submit without a file, or choose an empty one or one above 64 KB, to see the messages. */
export const Default: Story = {};

export const Chosen: Story = {
  args: {
    initial: new File(['x'.repeat(1700)], 'edge-runner-for-the-munich-cluster.2026-12.pem'),
  },
};

export const Disabled: Story = { args: { disabled: true } };
