import type { Meta, StoryObj } from '@storybook/react-vite';

import { TimeSeriesChart } from '../../src/chart';

const start = Date.UTC(2026, 2, 1, 10, 0, 0);
const points = Array.from({ length: 36 }, (_, index) => ({
  timestamp: new Date(start + index * 5 * 60_000),
  value: 40 + 25 * Math.sin(index / 5) + (index % 4) * 2,
}));

const meta: Meta = {
  title: 'Data display/TimeSeriesChart',
  component: TimeSeriesChart,
  parameters: {
    docs: {
      description: {
        component:
          'A line or area chart of timestamped values, from the `@oakestra/ui/chart` subpath. Recharts loads when the first chart renders; a placeholder of the same height holds its place.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="w-[36rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
};

export default meta;

export const Area: StoryObj = {
  render: () => <TimeSeriesChart label="CPU usage" unit="percent" data={points} />,
};

export const Line: StoryObj = {
  render: () => (
    <TimeSeriesChart label="CPU usage" unit="percent" data={points} variant="line" showLabel />
  ),
};

/** `null` is a known gap: the line stops and starts again instead of bridging the outage. */
export const Gap: StoryObj = {
  render: () => (
    <TimeSeriesChart
      label="CPU usage"
      unit="percent"
      data={points.map((point, index) =>
        index > 14 && index < 20 ? { ...point, value: null } : point,
      )}
    />
  ),
};

/** The workers report at different times; the tooltip lists the ones measured at that moment. */
export const SeveralSeries: StoryObj = {
  render: () => (
    <TimeSeriesChart
      label="CPU per worker"
      unit="percent"
      variant="line"
      series={['edge-1', 'edge-2', 'edge-3'].map((key, worker) => ({
        key,
        label: key,
        data: points
          .filter((_, index) => index % (worker + 1) === 0)
          .map((point) => ({ ...point, value: point.value / (worker + 1) })),
      }))}
    />
  ),
};

/** `domain` fixes the axis, here to the memory of the machine. */
export const Bytes: StoryObj = {
  render: () => (
    <TimeSeriesChart
      label="Memory"
      unit="bytes"
      domain={[0, 128 * 1024 ** 3]}
      data={points.map((point) => ({ ...point, value: point.value * 1024 ** 3 }))}
    />
  ),
};

export const NoData: StoryObj = {
  render: () => <TimeSeriesChart label="CPU usage" data={[]} />,
};
