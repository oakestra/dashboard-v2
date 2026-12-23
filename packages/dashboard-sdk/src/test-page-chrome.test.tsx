import '@testing-library/jest-dom/vitest';
import { PageLink, TabNav, TabNavLink, UnsavedChangesGuard } from '@oakestra/ui';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { Outlet } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';

import { useAddonPath } from './hooks';
import { renderAddon, renderInHost } from './testing';

afterEach(cleanup);

function Layout() {
  const addonPath = useAddonPath();
  return (
    <>
      <TabNav label="Pools">
        <TabNavLink href={addonPath()} end>
          All
        </TabNavLink>
        <TabNavLink href={addonPath('archive')}>Archive</TabNavLink>
      </TabNav>
      <Outlet />
    </>
  );
}

function Editor() {
  const [dirty, setDirty] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setDirty(!dirty)}>
        Toggle
      </button>
      <UnsavedChangesGuard when={dirty} />
    </>
  );
}

describe('the page chrome of the test host', () => {
  it('follows PageLink and TabNavLink through the router', () => {
    renderAddon({
      routes: [
        {
          path: '',
          Component: Layout,
          children: [
            { index: true, Component: () => <PageLink href="/applications">Leave</PageLink> },
            { path: 'archive', Component: () => <h1>Archive</h1> },
          ],
        },
      ],
    });
    expect(screen.getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('link', { name: 'Archive' }));
    expect(screen.getByRole('heading', { name: 'Archive' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'All' })).not.toHaveAttribute('aria-current');

    fireEvent.click(screen.getByRole('link', { name: 'All' }));
    fireEvent.click(screen.getByRole('link', { name: 'Leave' }));
    expect(screen.getByText('Outside the addon: /applications')).toBeVisible();
  });

  it('keeps the aria-current a caller sets', () => {
    renderInHost(
      <PageLink href="/addons/test-addon" aria-current={false}>
        Here
      </PageLink>,
    );
    expect(screen.getByRole('link')).toHaveAttribute('aria-current', 'false');
  });

  it('says whether leaving would ask', () => {
    const { leaveGuard, unmount } = renderInHost(<Editor />);
    expect(leaveGuard.active).toBe(false);
    const toggle = screen.getByRole('button', { name: 'Toggle' });
    fireEvent.click(toggle);
    expect(leaveGuard.active).toBe(true);
    fireEvent.click(toggle);
    expect(leaveGuard.active).toBe(false);
    fireEvent.click(toggle);
    unmount();
    expect(leaveGuard.active).toBe(false);
  });
});
