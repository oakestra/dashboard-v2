import type { Meta, StoryObj } from '@storybook/react-vite';

import { Meter } from '../../src';

const meta = {
  title: 'Data display/Meter',
  component: Meter,
  args: { label: 'Memory', value: 9.6, max: 16, valueText: '9.6 of 16 GB' },
  decorators: [
    (Story) => (
      <div className="w-72 max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Meter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Percent: Story = {
  args: { label: 'CPU', value: 42, max: undefined, valueText: undefined },
};

/** The caller decides from where on a value needs attention. */
export const Tones: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Meter label="Tokens of alice" value={12_000} max={50_000} valueText="12K of 50K" />
      <Meter
        label="Tokens of bob"
        value={44_000}
        max={50_000}
        valueText="44K of 50K"
        tone="warning"
      />
      <Meter
        label="Tokens of carol"
        value={61_000}
        max={50_000}
        valueText="61K of 50K"
        tone="destructive"
      />
    </div>
  ),
};
