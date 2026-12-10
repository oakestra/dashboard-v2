import type { Meta, StoryObj } from '@storybook/react-vite';
import { BookOpenIcon, MessageCircleIcon } from 'lucide-react';

import { LinkList, LinkListItem, SectionCard, StatusBadge } from '../../src';

const meta = {
  title: 'Data display/LinkList',
  component: LinkList,
  decorators: [
    (Story) => (
      <div className="w-[28rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LinkList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  render: () => (
    <LinkList>
      <LinkListItem
        href="/help"
        icon={<BookOpenIcon />}
        title="Documentation"
        description="Guides for operators and addon authors"
      />
      <LinkListItem
        external
        href="https://example.com/chat"
        icon={<MessageCircleIcon />}
        title="Community chat"
        description="Ask a question"
      />
      <LinkListItem href="/settings" title="Settings" />
    </LinkList>
  ),
};

export const WithSlots: Story = {
  render: () => (
    <LinkList>
      <LinkListItem
        href="/applications/shop"
        leading={<StatusBadge tone="success">Running</StatusBadge>}
        leadingClassName="w-24"
        title="shop"
        description="4 services in 2 clusters"
        trailing={<StatusBadge tone="warning">1 problem</StatusBadge>}
      />
      <LinkListItem
        href="/applications/ingest"
        leading={<StatusBadge tone="info">Deploying</StatusBadge>}
        leadingClassName="w-24"
        title="ingest"
        description="A long description that does not fit on one line is cut off at the end"
      />
      <LinkListItem
        href="/applications/archive"
        leading={<StatusBadge tone="neutral">Stopped</StatusBadge>}
        leadingClassName="w-24"
        title="archive"
      />
    </LinkList>
  ),
};

export const FlushInSectionCard: Story = {
  render: () => (
    <SectionCard
      title="Addon settings"
      description="Each addon keeps its settings on its own page."
      flush
    >
      <LinkList flush>
        <LinkListItem
          href="/addons/carbon/settings"
          title="Carbon"
          description="Emission factors"
        />
        <LinkListItem href="/addons/flops/settings" title="Flops" description="Pools and rounds" />
      </LinkList>
    </SectionCard>
  ),
};
