import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { QueryState, type QueryLike } from './query-state';

function query<T>(partial: Partial<QueryLike<T>>): QueryLike<T> {
  return { status: 'success', data: undefined, error: null, refetch: vi.fn(), ...partial };
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

describe('QueryState', () => {
  it('shows a placeholder while pending', () => {
    render(
      <QueryState query={query<string>({ status: 'pending' })} errorTitle="Could not load">
        {(data) => <p>{data}</p>}
      </QueryState>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
  });

  it('passes the data of every query in order', () => {
    render(
      <QueryState
        queries={[query({ data: 'app' }), query({ data: 3 })] as const}
        errorTitle="Could not load"
      >
        {(name, count) => (
          <p>
            {name} has {count + 1}
          </p>
        )}
      </QueryState>,
    );
    expect(screen.getByText('app has 4')).toBeInTheDocument();
  });

  it('shows the error with a retry that refetches only what failed', async () => {
    const ok = query({ data: 'fine' });
    const broken = query<string>({ status: 'error', error: new Error('No route to host') });
    render(
      <QueryState queries={[ok, broken] as const} errorTitle="Could not load the clusters">
        {() => <p>content</p>}
      </QueryState>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the clusters');
    expect(screen.getByRole('alert')).toHaveTextContent('No route to host');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(broken.refetch).toHaveBeenCalledOnce();
    expect(ok.refetch).not.toHaveBeenCalled();
  });

  it('turns a 404 into a not-found message with a way back', () => {
    render(
      <QueryState
        query={query<string>({ status: 'error', error: new HttpError(404, 'Not found') })}
        errorTitle="Could not load the application"
        notFound={{
          title: 'Application not found',
          description: 'It may have been deleted.',
          back: { href: '/applications', label: 'All applications' },
        }}
      >
        {() => <p>content</p>}
      </QueryState>,
    );
    expect(screen.getByRole('heading', { name: 'Application not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All applications' })).toHaveAttribute(
      'href',
      '/applications',
    );
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('shows a 404 as an error when the caller did not ask for a not-found state', () => {
    render(
      <QueryState
        query={query<string>({ status: 'error', error: new HttpError(404, 'Not found') })}
        errorTitle="Could not load the list"
      >
        {() => <p>content</p>}
      </QueryState>,
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('offers no retry on a 403', () => {
    render(
      <QueryState
        query={query<string>({ status: 'error', error: new HttpError(403, 'Forbidden') })}
        errorTitle="Could not load"
      >
        {() => <p>content</p>}
      </QueryState>,
    );
    expect(screen.getByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('shows the not-found view for a query that succeeded without the thing', () => {
    const query = {
      status: 'success' as const,
      data: null as { name: string } | null,
      error: null,
      refetch: () => {},
    };
    render(
      <QueryState
        query={query}
        errorTitle="Could not load the cluster"
        notFound={{
          title: 'Cluster not found',
          back: { href: '/clusters', label: 'All clusters' },
        }}
      >
        {(cluster) => <p>{cluster.name}</p>}
      </QueryState>,
    );
    expect(screen.getByText('Cluster not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All clusters' })).toHaveAttribute('href', '/clusters');
  });

  describe('when a refetch fails over loaded data', () => {
    const stale = (error: Error) => query({ status: 'error', data: 'shop', error });
    const notFound = { title: 'Application not found' };

    it('keeps the content, for one query and for several', () => {
      const failed = stale(new Error('No route to host'));
      render(
        <>
          <QueryState query={failed} errorTitle="Could not load">
            {(name) => <p>one {name}</p>}
          </QueryState>
          <QueryState queries={[failed, query({ data: 3 })] as const} errorTitle="Could not load">
            {(name, count) => (
              <p>
                many {name} {count}
              </p>
            )}
          </QueryState>
        </>,
      );
      expect(screen.getByText('one shop')).toBeInTheDocument();
      expect(screen.getByText('many shop 3')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it.each([
      [404, 'Application not found'],
      [403, 'Access denied'],
    ])('replaces the content on a %s unless keepOnError is set', (status, title) => {
      const gone = stale(new HttpError(status, 'Nope'));
      const props = { query: gone, errorTitle: 'Could not load', notFound };
      const { rerender } = render(
        <QueryState {...props}>{(name) => <p>content {name}</p>}</QueryState>,
      );
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();

      rerender(
        <QueryState {...props} keepOnError>
          {(name) => <p>content {name}</p>}
        </QueryState>,
      );
      expect(screen.getByText('content shop')).toBeInTheDocument();
    });

    it('says the data is stale on request, without remounting the content', async () => {
      const failed = stale(new Error('No route to host'));
      const view = (current: QueryLike<string>) => (
        <QueryState query={current} errorTitle="Could not load" staleNotice>
          {() => <input aria-label="Draft" />}
        </QueryState>
      );
      const { rerender } = render(view(query({ data: 'shop' })));
      await userEvent.type(screen.getByLabelText('Draft'), 'unsaved');

      rerender(view(failed));
      expect(screen.getByRole('status')).toHaveTextContent('Showing the last known data');
      expect(screen.getByLabelText('Draft')).toHaveValue('unsaved');
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(failed.refetch).toHaveBeenCalledOnce();
    });
  });
});
