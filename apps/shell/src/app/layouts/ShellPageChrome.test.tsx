import { Page, PageLink, TabNavLink, UnsavedChangesGuard } from '@oakestra/ui';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { createMemoryRouter, Outlet, RouterProvider, useNavigate } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { RouteHandle } from '../../core/router/route-handle';
import { ShellPageChrome } from './ShellPageChrome';

function Editor() {
  const [dirty, setDirty] = useState(false);
  const navigate = useNavigate();
  return (
    <Page title="Runner settings">
      <button onClick={() => setDirty(true)}>Edit</button>
      <button
        onClick={() => {
          // What a form does on success: drop the draft and leave in the same tick.
          setDirty(false);
          void navigate('/other');
        }}
      >
        Save and leave
      </button>
      <PageLink href="/other">Other page</PageLink>
      <PageLink href="/settings?tab=keys">Keys tab</PageLink>
      <TabNavLink href="/settings" current={false}>
        General tab
      </TabNavLink>
      <TabNavLink href="/settings">Path tab</TabNavLink>
      <UnsavedChangesGuard when={dirty} />
    </Page>
  );
}

function SlowPage() {
  const [name, setName] = useState<string>();
  return (
    <Page title={name} fallbackTitle="Application" loading={name === undefined}>
      <button onClick={() => setName('shop')}>Finish loading</button>
    </Page>
  );
}

function renderChrome(route = '/settings') {
  const router = createMemoryRouter(
    [
      {
        element: (
          <ShellPageChrome>
            <Outlet />
          </ShellPageChrome>
        ),
        children: [
          { path: 'settings', element: <Editor /> },
          {
            path: 'other',
            element: <p>Other content</p>,
            handle: { crumb: 'Other' } satisfies RouteHandle,
          },
          { path: 'slow', element: <SlowPage /> },
          { path: 'bare', element: <p>Bare content</p> },
        ],
      },
    ],
    { initialEntries: [route] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('<ShellPageChrome>', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('names the tab after the page, a crumb, or the app', async () => {
    const router = renderChrome();
    await waitFor(() => expect(document.title).toBe('Runner settings - Oakestra'));
    await router.navigate('/other');
    await waitFor(() => expect(document.title).toBe('Other - Oakestra'));
    await router.navigate('/bare');
    await waitFor(() => expect(document.title).toBe('Oakestra'));
  });

  it('waits for the final title before it reads out a page that is still loading', async () => {
    vi.useFakeTimers();
    const router = renderChrome();
    await act(() => router.navigate('/slow'));
    expect(document.title).toBe('Application - Oakestra');
    const announcer = screen.getByTestId('route-announcer');
    act(() => void vi.advanceTimersByTime(2000));
    expect(announcer).toHaveTextContent('');

    act(() => screen.getByRole('button', { name: 'Finish loading' }).click());
    act(() => void vi.advanceTimersByTime(600));
    expect(announcer).toHaveTextContent('shop - Oakestra');
  });

  it('reads out the stand-in when a page takes very long to load', async () => {
    vi.useFakeTimers();
    const router = renderChrome();
    await act(() => router.navigate('/slow'));
    act(() => void vi.advanceTimersByTime(3100));
    expect(screen.getByTestId('route-announcer')).toHaveTextContent('Application - Oakestra');
  });

  it('lets a tab that says it is not current overrule the path', async () => {
    renderChrome();
    expect(await screen.findByRole('link', { name: 'Path tab' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'General tab' })).toHaveAttribute(
      'aria-current',
      'false',
    );
  });

  it('navigates page links through the router', async () => {
    renderChrome();
    await userEvent.click(screen.getByRole('link', { name: 'Other page' }));
    expect(await screen.findByText('Other content')).toBeInTheDocument();
  });

  it('asks before leaving with unsaved changes, but not for search params', async () => {
    const user = userEvent.setup();
    const router = renderChrome();
    await user.click(screen.getByRole('button', { name: 'Edit' }));

    await user.click(screen.getByRole('link', { name: 'Keys tab' }));
    expect(router.state.location.search).toBe('?tab=keys');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Other page' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Discard unsaved changes?' });
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe('/settings');

    await user.click(screen.getByRole('link', { name: 'Other page' }));
    await user.click(await screen.findByRole('button', { name: 'Discard' }));
    expect(await screen.findByText('Other content')).toBeInTheDocument();
  });

  it('lets a form leave right after it saved', async () => {
    const user = userEvent.setup();
    renderChrome();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save and leave' }));
    expect(await screen.findByText('Other content')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
