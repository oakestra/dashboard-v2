import type { Meta, StoryObj } from '@storybook/react-vite';

import { RelativeTime } from '../../src';

const meta = {
  title: 'Data display/RelativeTime',
  component: RelativeTime,
  args: { value: new Date(Date.now() - 5 * 60_000) },
} satisfies Meta<typeof RelativeTime>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const Missing: Story = { args: { value: null } };

export const InvalidWithFallback: Story = { args: { value: 'not a date', fallback: 'Never' } };
