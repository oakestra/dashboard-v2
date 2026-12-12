import type { Meta, StoryObj } from '@storybook/react-vite';
import { InboxIcon } from 'lucide-react';

import { Button, CrashState, ForbiddenState, NotFoundState, PageMessage } from '../../src';

const meta = {
  title: 'Feedback/PageMessage',
  component: PageMessage,
  args: {
    icon: <InboxIcon />,
    title: 'The service has no logs yet',
    children: 'Logs appear once an instance has started.',
  },
  argTypes: { icon: { control: false }, actions: { control: false } },
  decorators: [
    (Story) => (
      <div className="w-[36rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PageMessage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NotFound: Story = {
  render: () => (
    <NotFoundState
      title="Application not found"
      back={{ href: '#applications', label: 'All applications' }}
    >
      It may have been deleted.
    </NotFoundState>
  ),
};

export const Forbidden: Story = { render: () => <ForbiddenState /> };

export const Crash: Story = {
  render: () => (
    <CrashState
      detail="TypeError: Cannot read properties of undefined (reading 'instances')"
      actions={<Button onClick={() => window.location.reload()}>Reload page</Button>}
    />
  ),
};

export const Standalone: Story = {
  render: () => <NotFoundState standalone code={404} back={{ href: '#home', label: 'Go home' }} />,
};
