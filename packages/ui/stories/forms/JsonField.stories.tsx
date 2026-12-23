import type { Meta, StoryObj } from '@storybook/react-vite';
import { z } from 'zod';

import { Form, FormSaveBar, JsonField, parseJson, useSchemaForm } from '../../src/form';

const schema = z.object({
  config: z.string().transform((text, ctx) => {
    const parsed = parseJson(text);
    if (parsed.ok) return parsed.value;
    ctx.addIssue(parsed.error.message);
    return z.NEVER;
  }),
});

function ConfigForm({ initial }: { initial: string }) {
  const form = useSchemaForm({ schema, defaultValues: { config: initial }, onSubmit: () => {} });
  return (
    <Form form={form} guard={false} className="flex max-w-120 flex-col gap-5">
      <JsonField
        name="config"
        label="Configuration"
        description="Passed to the planner as it is."
        placeholder={'{\n  "model": "small"\n}'}
      />
      <FormSaveBar mode="create" submitLabel="Add integration" />
    </Form>
  );
}

const meta = {
  title: 'Forms/JsonField',
  component: ConfigForm,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof ConfigForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Submit it to see where the mistake is: the comma in line 3 has nothing after it. */
export const Default: Story = {
  args: { initial: '{\n  "model": "small",\n  "retries": 3,\n}' },
};

export const Empty: Story = { args: { initial: '' } };
