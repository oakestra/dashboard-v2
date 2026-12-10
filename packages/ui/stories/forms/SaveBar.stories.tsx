import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { SaveBar } from '../../src';

const meta = {
  title: 'Forms/SaveBar',
  component: SaveBar,
  args: { dirtyCount: 2, onDiscard: fn(), onShowErrors: fn() },
  decorators: [
    (Story) => (
      <div className="w-[40rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SaveBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unsaved: Story = {};

export const Clean: Story = { args: { dirtyCount: 0 } };

export const Saving: Story = { args: { pending: true } };

export const WithErrors: Story = { args: { errorCount: 3 } };

export const CreateForm: Story = {
  args: {
    dirtyCount: undefined,
    onDiscard: undefined,
    cancel: { onClick: fn() },
    submitLabel: 'Create pool',
    pendingLabel: 'Creating...',
  },
};
