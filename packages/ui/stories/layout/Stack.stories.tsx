import type { Meta, StoryObj } from '@storybook/react-vite';
import type * as React from 'react';

import { Button, Inline, Stack, StatusBadge, type LayoutGap } from '../../src';

const GAPS: { gap: LayoutGap; size: string }[] = [
  { gap: 'xs', size: '6px' },
  { gap: 'sm', size: '12px' },
  { gap: 'md', size: '16px' },
  { gap: 'lg', size: '24px' },
];

function Block({ children }: { children: React.ReactNode }) {
  return <div className="rounded-md border bg-muted px-3 py-2 text-sm">{children}</div>;
}

const meta = {
  title: 'Layout/Stack and Inline',
  component: Stack,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The two layout primitives with the standard gaps (`xs`, `sm`, `md`, `lg`), so pages do not each pick their own `gap-*`. `Stack` puts children below each other, `Inline` next to each other and wraps them when they run out of room.',
      },
    },
  },
  args: {
    gap: 'md',
    children: (
      <>
        <Block>munich-1</Block>
        <Block>berlin-2</Block>
        <Block>paris-3</Block>
      </>
    ),
  },
  argTypes: {
    gap: { control: 'inline-radio', options: GAPS.map(({ gap }) => gap) },
    children: { control: false },
  },
} satisfies Meta<typeof Stack>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="w-64">
      <Stack {...args} />
    </div>
  ),
};

export const StackGaps: Story = {
  render: (args) => (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-8">
      {GAPS.map(({ gap, size }) => (
        <div key={gap} className="space-y-2">
          <code className="text-xs text-muted-foreground">
            gap=&quot;{gap}&quot; ({size})
          </code>
          <Stack {...args} gap={gap} />
        </div>
      ))}
    </div>
  ),
};

/** `Inline` defaults to `sm` and centered items. */
export const InlineGaps: Story = {
  render: (args) => (
    <div className="space-y-6">
      {GAPS.map(({ gap, size }) => (
        <div key={gap} className="space-y-2">
          <code className="text-xs text-muted-foreground">
            gap=&quot;{gap}&quot; ({size})
          </code>
          <Inline gap={gap}>{args.children}</Inline>
        </div>
      ))}
    </div>
  ),
};

/** `justify="between"` pushes the actions to the end of a toolbar row. */
export const InlineToolbar: Story = {
  render: () => (
    <div className="max-w-xl rounded-lg border p-4">
      <Inline justify="between">
        <Inline gap="xs">
          <span className="text-sm font-medium">video-analytics</span>
          <StatusBadge tone="success">Running</StatusBadge>
        </Inline>
        <Inline gap="sm">
          <Button variant="outline" size="sm">
            Restart
          </Button>
          <Button size="sm">Add service</Button>
        </Inline>
      </Inline>
    </div>
  ),
};

/** Stacks and rows nest: a stack of rows is the usual shape of a small panel. */
export const Nested: Story = {
  render: () => (
    <Stack gap="sm" className="max-w-sm">
      {['frontend', 'api', 'cache'].map((service) => (
        <Inline key={service} justify="between" className="rounded-md border px-3 py-2">
          <span className="text-sm">{service}</span>
          <StatusBadge tone="success">Running</StatusBadge>
        </Inline>
      ))}
    </Stack>
  ),
};
