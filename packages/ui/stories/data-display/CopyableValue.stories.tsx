import type { Meta, StoryObj } from '@storybook/react-vite';

import { CopyableValue, Fact, FactList, Toaster } from '../../src';

const meta = {
  title: 'Data display/CopyableValue',
  component: CopyableValue,
  args: { value: 'https://oak.example.com/addons/chat/api/v1', label: 'Copy base URL' },
  decorators: [
    (Story) => (
      <div className="w-80 max-w-[calc(100vw-2rem)] text-sm">
        <Story />
        <Toaster />
      </div>
    ),
  ],
} satisfies Meta<typeof CopyableValue>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Cut off where the room ends, the tooltip has the rest. */
export const InFacts: Story = {
  render: (args) => (
    <FactList>
      <Fact label="Base URL">
        <CopyableValue {...args} />
      </Fact>
      <Fact label="Worker ID">
        <CopyableValue value="64a1f0c2e4b0a1b2c3d4e5f6" label="Copy worker ID" />
      </Fact>
    </FactList>
  ),
};
