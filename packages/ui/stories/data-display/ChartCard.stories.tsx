import type { Meta, StoryObj } from '@storybook/react-vite';

import { ChartCard, TimeSeriesChart } from '../../src/chart';

const start = Date.UTC(2026, 2, 1, 10, 0, 0);
const points = Array.from({ length: 24 }, (_, index) => ({
  timestamp: new Date(start + index * 5 * 60_000),
  value: 40 + 20 * Math.sin(index / 4),
}));

const meta = {
  title: 'Data display/ChartCard',
  component: ChartCard,
  args: {
    title: 'CPU usage',
    description: 'Mean over all workers.',
    children: <TimeSeriesChart title="CPU usage" unit="percent" data={points} />,
  },
  argTypes: { actions: { control: false }, children: { control: false } },
  decorators: [
    (Story) => (
      <div className="w-[36rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChartCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = { args: { loading: true } };

export const Empty: Story = { args: { empty: true } };

export const CustomHeight: Story = { args: { height: 160 } };
