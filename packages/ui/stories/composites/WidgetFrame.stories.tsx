import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button, WidgetFrame } from '../../src';

const meta = {
  title: 'Composites/WidgetFrame',
  component: WidgetFrame,
  args: {
    title: 'Clusters',
    description: 'Reporting in the last 5 minutes.',
    actions: (
      <Button variant="outline" size="sm">
        View all
      </Button>
    ),
    children: <p className="text-sm text-muted-foreground">Widget content.</p>,
  },
  argTypes: {
    actions: { control: false },
    footer: { control: false },
    children: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="grid w-[40rem] max-w-[calc(100vw-2rem)] grid-cols-2 gap-4">
        <Story />
        <WidgetFrame title="Neighbour">Fills the same row height.</WidgetFrame>
      </div>
    ),
  ],
} satisfies Meta<typeof WidgetFrame>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithFooter: Story = {
  args: { footer: <span className="text-sm">Updated just now</span> },
};

export const Loading: Story = { args: { loading: true } };
