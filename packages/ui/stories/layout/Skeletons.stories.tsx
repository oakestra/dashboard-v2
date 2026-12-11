import type { Meta, StoryObj } from '@storybook/react-vite';

import { BodySkeleton, PageSkeleton, SectionCard, SectionSkeleton } from '../../src';

const PRESETS = ['list', 'detail', 'form', 'cards'] as const;

const meta = {
  title: 'Layout/Skeletons',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'Loading placeholders shaped like what replaces them. Pages usually get them through `QueryState` (`skeleton`, `scope`); use them directly only where no query decides.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** A whole page, header included, while its code or first data loads. */
export const Page: Story = {
  render: () => (
    <div className="space-y-12">
      {PRESETS.map((preset) => (
        <section key={preset} className="space-y-3">
          <code className="text-xs text-muted-foreground">preset=&quot;{preset}&quot;</code>
          <PageSkeleton preset={preset} />
        </section>
      ))}
    </div>
  ),
};

/** The content below a page header that is already shown. Announced once as "Loading". */
export const Body: Story = {
  render: () => (
    <div className="space-y-12">
      {PRESETS.map((preset) => (
        <section key={preset} className="space-y-3">
          <code className="text-xs text-muted-foreground">preset=&quot;{preset}&quot;</code>
          <BodySkeleton preset={preset} />
        </section>
      ))}
    </div>
  ),
};

/** The content of one section or card; `rows` is the number of text lines it stands in for. */
export const Section: Story = {
  render: () => (
    <div className="grid max-w-3xl gap-4 md:grid-cols-2">
      <SectionCard title="Placement">
        <SectionSkeleton />
      </SectionCard>
      <SectionCard title="Recent events">
        <SectionSkeleton rows={5} />
      </SectionCard>
    </div>
  ),
};
