import type { Meta, StoryObj } from '@storybook/react-vite';

import { CodeBlock, InlineCode } from '../../src';

const meta = {
  title: 'Data display/CodeBlock',
  component: CodeBlock,
  args: {
    code: 'docker run --rm -p 8080:80 nginx:latest',
    language: 'bash',
    title: 'Run locally',
  },
  decorators: [
    (Story) => (
      <div className="w-[32rem] max-w-[calc(100vw-2rem)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CodeBlock>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const WithoutHeader: Story = {
  args: { title: undefined, language: undefined, copy: false },
};

export const WrappedAndLimited: Story = {
  args: {
    wrap: true,
    maxHeight: 96,
    code: Array.from({ length: 12 }, (_, i) => `line ${i + 1}: ${'lorem ipsum '.repeat(8)}`).join(
      '\n',
    ),
  },
};

export const Inline: Story = {
  render: () => (
    <p className="text-sm">
      Set <InlineCode>API_URL</InlineCode> before starting the dashboard.
    </p>
  ),
};
