import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { Fact, FactList, Page, QueryState, SectionCard, type QueryLike } from '../../src';

// QueryState reads only `status`, `data`, `error` and `refetch`, so plain objects stand in for
// `useQuery` results and the stories need no QueryClient.
function pending<T>(): QueryLike<T> {
  return { status: 'pending', data: undefined, error: null, refetch: () => {} };
}

function failed<T>(error: unknown, refetch: () => unknown = () => {}): QueryLike<T> {
  return { status: 'error', data: undefined, error, refetch };
}

function succeeded<T>(data: T): QueryLike<T> {
  return { status: 'success', data, error: null, refetch: () => {} };
}

// Shaped like `ApiError` from @oakestra/api: an Error with a readable message and an HTTP status,
// which is what QueryState checks for 403 and 404.
class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface Application {
  name: string;
  namespace: string;
  services: number;
}

const application: Application = { name: 'video-analytics', namespace: 'edge', services: 3 };

function ApplicationFacts({ app }: { app: Application }) {
  return (
    <FactList>
      <Fact label="Name">{app.name}</Fact>
      <Fact label="Namespace">{app.namespace}</Fact>
      <Fact label="Services">{app.services}</Fact>
    </FactList>
  );
}

const meta = {
  title: 'Layout/QueryState',
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The loading, error, forbidden and not-found states of one or more queries, below a page header or inside a section, so the title stays while the state changes. `children` is a render function that gets the data once every query has it.',
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Success: Story = {
  render: () => (
    <Page title="video-analytics">
      <QueryState query={succeeded(application)} errorTitle="Could not load the application">
        {(app) => <ApplicationFacts app={app} />}
      </QueryState>
    </Page>
  ),
};

/** The `skeleton` preset gives the placeholder the shape of what replaces it. */
export const LoadingList: Story = {
  render: () => (
    <Page title="Applications">
      <QueryState query={pending()} skeleton="list" errorTitle="Could not load the applications">
        {() => null}
      </QueryState>
    </Page>
  ),
};

/** `detail` is the default preset. */
export const LoadingDetail: Story = {
  render: () => (
    <Page title={undefined} fallbackTitle="Application" loading>
      <QueryState query={pending()} skeleton="detail" errorTitle="Could not load the application">
        {() => null}
      </QueryState>
    </Page>
  ),
};

export const LoadingForm: Story = {
  render: () => (
    <Page title="Edit service" width="form">
      <QueryState query={pending()} skeleton="form" errorTitle="Could not load the service">
        {() => null}
      </QueryState>
    </Page>
  ),
};

export const LoadingCards: Story = {
  render: () => (
    <Page title="Marketplace">
      <QueryState query={pending()} skeleton="cards" errorTitle="Could not load the marketplace">
        {() => null}
      </QueryState>
    </Page>
  ),
};

/** Inside a card: `scope="section"` without a preset shows a few text lines. */
export const SectionScope: Story = {
  render: () => (
    <div className="max-w-md">
      <SectionCard title="Placement" description="Where the services run.">
        <QueryState query={pending()} scope="section" errorTitle="Could not load the placement">
          {() => null}
        </QueryState>
      </SectionCard>
    </div>
  ),
};

/** Try again calls `refetch` of every failed query. This one succeeds on the second try. */
export const Failed: Story = {
  render: function FailedStory() {
    const [query, setQuery] = React.useState<QueryLike<Application>>(() =>
      failed(new HttpError(502, 'The system manager is not reachable.'), retry),
    );
    function retry() {
      setQuery(pending());
      setTimeout(() => setQuery(succeeded(application)), 1200);
    }
    return (
      <Page title={undefined} fallbackTitle="Application">
        <QueryState query={query} errorTitle="Could not load the application">
          {(app) => <ApplicationFacts app={app} />}
        </QueryState>
      </Page>
    );
  },
};

/**
 * A refetch that fails keeps the content. For a query with `meta.silent`, where no toast says so,
 * `staleNotice` adds a line above it.
 */
export const Stale: Story = {
  render: () => (
    <Page title="Shop">
      <QueryState
        query={{ ...succeeded(application), status: 'error', error: new Error('No route to host') }}
        errorTitle="Could not load the application"
        staleNotice
      >
        {(app) => <ApplicationFacts app={app} />}
      </QueryState>
    </Page>
  ),
};

/** A 403 has no retry button: trying again cannot grant access. */
export const Forbidden: Story = {
  render: () => (
    <Page title={undefined} fallbackTitle="Application">
      <QueryState
        query={failed(new HttpError(403, 'Forbidden'))}
        errorTitle="Could not load the application"
      >
        {() => null}
      </QueryState>
    </Page>
  ),
};

/** With `notFound`, a 404 becomes a not-found message with a way back. */
export const NotFound: Story = {
  render: () => (
    <Page title={undefined} fallbackTitle="Application">
      <QueryState
        query={failed<Application>(new HttpError(404, 'Application not found'))}
        errorTitle="Could not load the application"
        notFound={{
          title: 'Application not found',
          description: 'It may have been deleted.',
          back: { href: '#', label: 'All applications' },
        }}
      >
        {(app) => <ApplicationFacts app={app} />}
      </QueryState>
    </Page>
  ),
};

/** A successful `null` (a detail picked out of a cached list with `select`) is not found too. */
export const NotFoundFromNull: Story = {
  render: () => (
    <Page title={undefined} fallbackTitle="Application">
      <QueryState
        query={succeeded<Application | null>(null)}
        errorTitle="Could not load the application"
        notFound={{
          title: 'Application not found',
          description: 'It may have been deleted.',
          back: { href: '#', label: 'All applications' },
        }}
      >
        {(app) => <ApplicationFacts app={app} />}
      </QueryState>
    </Page>
  ),
};

/** Without `notFound` a 404 is an error like any other, which is right for lists. */
export const NotFoundWithoutOption: Story = {
  render: () => (
    <Page title="Applications">
      <QueryState
        query={failed(new HttpError(404, 'The endpoint does not exist.'))}
        skeleton="list"
        errorTitle="Could not load the applications"
      >
        {() => null}
      </QueryState>
    </Page>
  ),
};

/** `queries` waits for all of them and passes their data in the same order. */
export const SeveralQueries: Story = {
  render: () => (
    <Page title="video-analytics">
      <QueryState
        queries={[succeeded(application), succeeded(['munich-1', 'berlin-2'])] as const}
        errorTitle="Could not load the application"
      >
        {(app, clusters) => (
          <FactList>
            <Fact label="Name">{app.name}</Fact>
            <Fact label="Clusters">{clusters.join(', ')}</Fact>
          </FactList>
        )}
      </QueryState>
    </Page>
  ),
};
