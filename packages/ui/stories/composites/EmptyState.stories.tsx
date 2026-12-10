import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppWindowIcon, PlusIcon, SearchXIcon } from 'lucide-react';

import { Button, EmptyState } from '../../src';

const meta = {
  title: 'Composites/EmptyState',
  component: EmptyState,
  args: {
    icon: <AppWindowIcon />,
    title: 'No applications yet',
    description: 'Applications group the services you deploy. Create one to get started.',
    actions: (
      <Button size="sm">
        <PlusIcon />
        New application
      </Button>
    ),
  },
  argTypes: {
    icon: { control: false },
    actions: { control: false },
  },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const NoResults: Story = {
  args: {
    icon: <SearchXIcon />,
    title: 'No matches',
    description: 'Nothing matches "edge-cluster". Try a different search.',
    actions: undefined,
  },
};

export const TitleOnly: Story = {
  args: { icon: undefined, description: undefined, actions: undefined, title: 'Nothing here yet' },
};

export const Framed: Story = { args: { framed: true } };

export const SmallInACard: Story = {
  args: {
    size: 'sm',
    actions: undefined,
    title: 'No metrics yet',
    description: 'The cluster has not reported any values.',
  },
  render: (args) => (
    <div className="w-96 max-w-[calc(100vw-2rem)] rounded-lg border bg-card shadow-xs">
      <EmptyState {...args} />
    </div>
  ),
};
