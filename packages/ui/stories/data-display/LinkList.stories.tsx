import type { Meta, StoryObj } from '@storybook/react-vite';
import { BookOpenIcon, MessageCircleIcon } from 'lucide-react';

import { LinkList, LinkListItem } from '../../src';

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
