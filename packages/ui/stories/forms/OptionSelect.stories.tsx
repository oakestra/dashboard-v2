import type { Meta, StoryObj } from '@storybook/react-vite';
import { useId, useState } from 'react';

import { Label, OptionSelect } from '../../src';

const meta = {
  title: 'Forms/OptionSelect',
  component: OptionSelect,
  args: {
    value: '',
    onValueChange: () => {},
    placeholder: 'Choose a cluster',
    options: [
      { value: 'eu', label: 'Europe' },
      { value: 'us', label: 'United States' },
      { value: 'ap', label: 'Asia Pacific', disabled: true },
    ],
  },
} satisfies Meta<typeof OptionSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  render: function Render(args) {
    const id = useId();
    const [value, setValue] = useState(args.value);
    return (
      <div className="grid w-64 gap-2">
        <Label htmlFor={id}>Cluster</Label>
        <OptionSelect {...args} id={id} className="w-full" value={value} onValueChange={setValue} />
      </div>
    );
  },
};

export const WithEmptyOption: Story = {
  args: { emptyOption: { label: 'Any cluster' } },
  render: function Render(args) {
    const id = useId();
    const [value, setValue] = useState('');
    return (
      <div className="grid w-64 gap-2">
        <Label htmlFor={id}>Cluster</Label>
        <OptionSelect {...args} id={id} className="w-full" value={value} onValueChange={setValue} />
      </div>
    );
  },
};
