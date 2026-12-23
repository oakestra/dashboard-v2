import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useState } from 'react';

import { LogViewer } from '../../src';

const line = (index: number) =>
  `2026-03-01T10:${String(Math.floor(index / 60) % 60).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}Z ${
    index % 7 === 0
      ? 'WARN  queue is filling up, 412 of 500 messages waiting for a worker that has not reported since the last heartbeat'
      : `INFO  handled request ${index} in ${(index * 37) % 90} ms`
  }\n`;
const lines = (count: number) => Array.from({ length: count }, (_, index) => line(index)).join('');

const meta = {
  title: 'Data display/LogViewer',
  component: LogViewer,
  args: { text: lines(80), updatedAt: Date.now(), downloadAs: 'frontend.log' },
  decorators: [
    (Story) => (
      <div className="w-[44rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LogViewer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A tail of 200 lines that grows every second. Scroll up: the lines in view stay where they are. */
export const Growing: Story = {
  render: function Render(args) {
    const [last, setLast] = useState(200);
    useEffect(() => {
      const timer = setInterval(() => setLast((current) => current + 3), 1000);
      return () => clearInterval(timer);
    }, []);
    const text = Array.from({ length: 200 }, (_, index) => line(last - 200 + index)).join('');
    return <LogViewer {...args} text={text} updatedAt={Date.now()} />;
  },
};

export const Large: Story = { args: { text: lines(60_000) } };

export const Empty: Story = {
  args: {
    text: undefined,
    emptyDescription: 'Output appears here once the instance has written something.',
  },
};
