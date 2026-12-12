import type { Meta, StoryObj } from '@storybook/react-vite';
import { PlusIcon } from 'lucide-react';

import {
  BodySkeleton,
  Button,
  CardGrid,
  EmptyState,
  NotFoundState,
  Page,
  PageSection,
  QueryErrorAlert,
  SectionCard,
  StatusBadge,
  Subsection,
  TabNav,
  TabNavLink,
} from '../../src';

const meta = {
  title: 'Layout/Page',
  component: Page,
  parameters: { layout: 'padded' },
  args: {
    title: 'video-analytics',
    description: 'Detects objects in camera streams at the edge.',
    meta: (
      <>
        <StatusBadge tone="success">Running</StatusBadge>
        <span>3 services</span>
        <span className="font-mono">6548a1f0c2</span>
      </>
    ),
    actions: (
      <Button>
        <PlusIcon aria-hidden />
        Add service
      </Button>
    ),
  },
  render: (args) => (
    <Page {...args}>
      <CardGrid>
        <SectionCard title="Placement" description="Where the services run.">
          <Subsection title="Clusters">
            <p className="text-sm text-muted-foreground">Two clusters in Munich.</p>
          </Subsection>
        </SectionCard>
        <SectionCard title="Traffic">
          <p className="text-sm text-muted-foreground">120 requests per second.</p>
        </SectionCard>
      </CardGrid>
      <PageSection title="Services" description="Sections without a frame hold framed content.">
        <EmptyState
          className="border border-dashed"
          title="No services yet"
          description="Add a service to deploy it."
        />
      </PageSection>
    </Page>
  ),
} satisfies Meta<typeof Page>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Status sits in `meta`, below the title and outside the h1. The page owns the gaps. */
export const Default: Story = {};

/** The header keeps its place while the data that names the page loads. */
export const Loading: Story = {
  args: { title: undefined, fallbackTitle: 'Application', pending: true },
  render: (args) => (
    <Page {...args}>
      <BodySkeleton preset="detail" />
    </Page>
  ),
};

export const Failed: Story = {
  args: { title: undefined, fallbackTitle: 'Application', meta: undefined, actions: undefined },
  render: (args) => (
    <Page {...args}>
      <QueryErrorAlert
        title="Could not load the application"
        error={new Error('The system manager is not reachable.')}
        onRetry={() => {}}
      />
    </Page>
  ),
};

export const NotFound: Story = {
  args: { title: undefined, fallbackTitle: 'Application', meta: undefined, actions: undefined },
  render: (args) => (
    <Page {...args}>
      <NotFoundState title="Application not found" back={{ href: '#', label: 'All applications' }}>
        It may have been deleted.
      </NotFoundState>
    </Page>
  ),
};

/** `readable` for prose and settings. The left edge is the same as on a default page. */
export const Readable: Story = {
  args: { width: 'readable', title: 'Help', meta: undefined, actions: undefined },
};

/** Sibling pages below one header are links, each with its own URL. */
export const WithRouteTabs: Story = {
  args: {
    title: 'Addons',
    description: undefined,
    meta: undefined,
    tabs: (
      <TabNav aria-label="Addon sections">
        <TabNavLink href="#" current>
          Installed
        </TabNavLink>
        <TabNavLink href="#">Marketplace</TabNavLink>
      </TabNav>
    ),
  },
};
