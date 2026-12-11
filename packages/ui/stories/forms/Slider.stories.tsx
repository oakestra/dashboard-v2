import type { Meta, StoryObj } from '@storybook/react-vite';

import { useState } from 'react';

import { Slider, StepSlider } from '../../src';

const meta = {
  title: 'Forms/Slider',
  component: Slider,
  args: { defaultValue: [40], thumbLabel: 'Replicas' },
  decorators: [
    (Story) => (
      <div className="w-72">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Slider>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Range: Story = {
  args: { defaultValue: [20, 70], thumbLabel: ['Minimum', 'Maximum'] },
};

export const Disabled: Story = { args: { disabled: true } };

const MEMORY_STEPS = [512, 1024, 2048, 4096, 8192, 16384];
const gigabytes = (mb: number) => (mb < 1024 ? `${mb} MB` : `${mb / 1024} GB`);

function MemorySteps({ disabled }: { disabled?: boolean }) {
  const [value, setValue] = useState(2048);
  return (
    <StepSlider
      label="Memory per job"
      steps={MEMORY_STEPS}
      value={value}
      onValueChange={setValue}
      format={gigabytes}
      tick={(mb) => (mb < 1024 ? `${mb}M` : `${mb / 1024}G`)}
      disabled={disabled}
    />
  );
}

/** A fixed list of values with the same room each, however far apart they are. */
export const Steps: Story = { render: () => <MemorySteps /> };
