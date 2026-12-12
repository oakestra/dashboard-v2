import type { Meta, StoryObj } from '@storybook/react-vite';

import { CopyButton, MetaList, StatusBadge } from '../../src';

const meta = {
  title: 'Data display/MetaList',
  component: MetaList,
  argTypes: { size: { control: 'inline-radio', options: ['default', 'xs'] } },
  args: {
    children: (
      <>
        <StatusBadge tone="success">Running</StatusBadge>
        <span className="tabular-nums">4 services</span>
        <span className="tabular-nums">0/1 running</span>
        <span className="inline-flex items-center gap-1">
          <span className="font-mono text-xs">nginx:1.27</span>
          <CopyButton value="nginx:1.27" label="Copy image" />
        </span>
      </>
    ),
  },
} satisfies Meta<typeof MetaList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Small: Story = {
  args: {
    size: 'xs',
    children: (
      <>
        <span>shop-ns</span>
        <span>Updated 5 min ago</span>
      </>
    ),
  },
};

export const Wrapping: Story = {
  decorators: [
    (Story) => (
      <div className="w-56">
        <Story />
      </div>
    ),
  ],
};
