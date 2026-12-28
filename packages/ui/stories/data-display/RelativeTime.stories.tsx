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

/** A time slightly ahead reads "now" (clocks differ) unless the value is a plan. */
export const Planned: Story = {
  args: { value: new Date(Date.now() + 45_000), allowFuture: true },
};

export const Missing: Story = { args: { value: null } };

export const InvalidWithFallback: Story = { args: { value: 'not a date', fallback: 'Never' } };
