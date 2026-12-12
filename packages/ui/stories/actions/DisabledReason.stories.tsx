import type { Meta, StoryObj } from '@storybook/react-vite';
import { PlayIcon } from 'lucide-react';

import { Button, DisabledReason } from '../../src';

const meta = {
  title: 'Actions/DisabledReason',
  component: DisabledReason,
  args: {
    reason: 'Every service already has an instance',
    children: (
      <Button variant="outline" disabled>
        <PlayIcon />
        Deploy all
      </Button>
    ),
  },
  argTypes: { children: { control: false } },
} satisfies Meta<typeof DisabledReason>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithoutReason: Story = {
  args: {
    reason: undefined,
    children: (
      <Button variant="outline">
        <PlayIcon />
        Deploy all
      </Button>
    ),
  },
};
