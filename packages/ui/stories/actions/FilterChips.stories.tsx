import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { FilterChips } from '../../src';

const meta = {
  title: 'Actions/FilterChips',
  component: FilterChips,
  args: {
    label: 'Filter by state',
    value: null,
    onValueChange: () => {},
    options: [
      { value: 'running', label: 'Running', count: 12 },
      { value: 'failed', label: 'Failed', count: 2 },
      { value: 'idle', label: 'Idle', count: 0 },
    ],
  },
} satisfies Meta<typeof FilterChips>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  render: function Render(args) {
    const [value, setValue] = useState<string | null>(args.value);
    return <FilterChips {...args} value={value} onValueChange={setValue} />;
  },
};
