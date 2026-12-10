import type { Meta, StoryObj } from '@storybook/react-vite';

import { TabCount, Tabs, TabsContent, TabsList, TabsTrigger } from '../../src';

const meta = {
  title: 'Data display/Tabs',
  component: Tabs,
  args: { defaultValue: 'overview' },
  render: (args) => (
    <Tabs {...args} className="w-96 max-w-[calc(100vw-2rem)]">
      <TabsList>
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="instances">Instances</TabsTrigger>
        <TabsTrigger value="sla">SLA</TabsTrigger>
        <TabsTrigger value="logs" disabled>
          Logs
        </TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="text-sm text-muted-foreground">
        Image, resources and the current state of the service.
      </TabsContent>
      <TabsContent value="instances" className="text-sm text-muted-foreground">
        One row per running instance, with its cluster and metrics.
      </TabsContent>
      <TabsContent value="sla" className="text-sm text-muted-foreground">
        The service part of the deployment descriptor.
      </TabsContent>
    </Tabs>
  ),
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SecondTab: Story = { args: { defaultValue: 'instances' } };

/** For switching the mode of one region, such as a toolbar. Page-level views use the underline. */
export const Segmented: Story = {
  args: { defaultValue: 'chat' },
  render: (args) => (
    <Tabs {...args} className="w-96 max-w-[calc(100vw-2rem)]">
      <TabsList variant="segmented">
        <TabsTrigger value="chat">Chat</TabsTrigger>
        <TabsTrigger value="completion">Completion</TabsTrigger>
      </TabsList>
      <TabsContent value="chat" className="text-sm text-muted-foreground">
        A conversation with the deployed model.
      </TabsContent>
      <TabsContent value="completion" className="text-sm text-muted-foreground">
        One prompt, one answer.
      </TabsContent>
    </Tabs>
  ),
};

export const WithCounts: Story = {
  render: (args) => (
    <Tabs {...args} className="w-96 max-w-[calc(100vw-2rem)]">
      <TabsList>
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="instances">
          Instances
          <TabCount count={12} />
        </TabsTrigger>
        <TabsTrigger value="sla">
          Problems
          <TabCount count={2} tone="warning" />
        </TabsTrigger>
      </TabsList>
    </Tabs>
  ),
};
