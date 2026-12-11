import type { Meta, StoryObj } from '@storybook/react-vite';

import { FormAlert } from '../../src';

const meta = {
  title: 'Forms/FormAlert',
  component: FormAlert,
  args: { title: 'Could not save the settings' },
  decorators: [
    (Story) => (
      <div className="max-w-form">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FormAlert>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The message of the error is shown. */
export const Default: Story = {
  args: { error: new Error('The backend did not answer (504).') },
};

/** Text that is not an error object goes in as children. */
export const WithText: Story = {
  args: { children: <p>Another admin changed these settings. Reload to see their version.</p> },
};
