import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { SubmitButton } from '../../src';

const meta = {
  title: 'Forms/SubmitButton',
  component: SubmitButton,
  args: { children: 'Save changes', onClick: fn() },
} satisfies Meta<typeof SubmitButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

/** `pending` disables the button and shows `pendingLabel` in place of the label. */
export const Pending: Story = { args: { pending: true, pendingLabel: 'Saving...' } };

export const Disabled: Story = { args: { disabled: true } };
