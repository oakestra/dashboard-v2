import type { Meta, StoryObj } from '@storybook/react-vite';

import { Fact, FactList } from '../../src';

const meta = {
  title: 'Composites/FactList',
  component: FactList,
  args: {
    children: (
      <>
        <Fact label="Location">Munich, DE</Fact>
        <Fact label="Workers">12</Fact>
        <Fact label="Version">v0.9.4</Fact>
        <Fact label="Skipped">{null}</Fact>
        <Fact label="Last report">2 minutes ago</Fact>
      </>
    ),
  },
  argTypes: {
    layout: { control: 'inline-radio', options: ['rows', 'columns', 'grid', 'inline'] },
    children: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="w-[36rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FactList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Rows: Story = {};

export const Columns: Story = { args: { layout: 'columns', labelWidth: '7rem' } };

export const Grid: Story = { args: { layout: 'grid' } };

export const Inline: Story = { args: { layout: 'inline' } };
