import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Button, formatDuration, RelativeTime, useNow } from '../../src';

const meta = {
  title: 'Data display/RelativeTime',
  component: RelativeTime,
  args: { value: new Date(Date.now() - 5 * 60_000) },
} satisfies Meta<typeof RelativeTime>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A time slightly ahead reads "now" (clocks differ) unless the value is a plan. */
export const Planned: Story = {
  args: { value: new Date(Date.now() + 45_000), allowFuture: true },
};

/** `useNow` is the clock for other texts that move with time. `null` stops it. */
export const RunningDuration: Story = {
  render: function Render() {
    const [start] = useState(() => Date.now());
    const [running, setRunning] = useState(true);
    const now = useNow(running ? 1_000 : null);
    return (
      <div className="flex items-center gap-3">
        <span className="text-sm tabular-nums">Running for {formatDuration(now - start)}</span>
        <Button variant="outline" size="sm" onClick={() => setRunning(!running)}>
          {running ? 'Stop' : 'Continue'}
        </Button>
      </div>
    );
  },
};

export const Missing: Story = { args: { value: null } };

export const InvalidWithFallback: Story = { args: { value: 'not a date', fallback: 'Never' } };
