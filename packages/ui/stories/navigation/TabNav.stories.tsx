import type { Meta, StoryObj } from '@storybook/react-vite';

import { TabCount, TabNav, TabNavLink } from '../../src';

const meta = {
  title: 'Navigation/TabNav',
  component: TabNav,
  args: { 'aria-label': 'Addon sections' },
  decorators: [
    (Story) => (
      <div className="w-[32rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TabNav>;

export default meta;
type Story = StoryObj<typeof meta>;

// Without a router nothing marks the current tab, so the stories pass `current` themselves.
export const Default: Story = {
  render: (args) => (
    <TabNav {...args}>
      <TabNavLink href="#installed" current>
        Installed
      </TabNavLink>
      <TabNavLink href="#marketplace" current={false}>
        Marketplace
      </TabNavLink>
    </TabNav>
  ),
};

export const WithCounts: Story = {
  render: (args) => (
    <TabNav {...args}>
      <TabNavLink href="#installed" current>
        Installed
        <TabCount count={4} tone="warning" toneLabel="Some addons need attention" />
      </TabNavLink>
      <TabNavLink href="#marketplace" current={false}>
        Marketplace
        <TabCount count={12} />
      </TabNavLink>
    </TabNav>
  ),
};
