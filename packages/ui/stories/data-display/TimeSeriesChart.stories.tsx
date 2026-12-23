import type { Meta, StoryObj } from '@storybook/react-vite';

import { useState } from 'react';

import { FilterChips } from '../../src';
import { TimeSeriesChart, useSeriesColors } from '../../src/chart';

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

const models = ['qwen', 'llama', 'mistral', 'other'];

/** The upper edge is the sum. `useSeriesColors` keeps the colors when the filter drops a series. */
export const Stacked: StoryObj = {
  render: function Render() {
    const [hidden, setHidden] = useState<string | null>(null);
    const shown = models.filter((model) => model !== hidden);
    const colors = useSeriesColors(shown, { other: 'other' });
    return (
      <div className="flex flex-col gap-4">
        <FilterChips
          label="Leave out"
          allLabel="Nothing"
          value={hidden}
          onValueChange={setHidden}
          options={models.map((model) => ({ value: model, label: model }))}
        />
        <TimeSeriesChart
          label="Tokens per model"
          stacked
          series={shown.map((model) => ({
            key: model,
            label: model,
            color: colors[model],
            data: points.map((point, index) => ({
              ...point,
              value: Math.round(point.value * (3 + Math.cos(index / 4 + models.indexOf(model)))),
            })),
          }))}
        />
      </div>
    );
  },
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
