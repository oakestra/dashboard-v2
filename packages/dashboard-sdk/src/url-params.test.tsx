import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
  createMemoryRouter,
  createPath,
  MemoryRouter,
  Router,
  RouterProvider,
  useLocation,
  useNavigate,
  type Location,
  type Path,
  type To,
} from 'react-router';
import { describe, expect, it } from 'vitest';

import { useListParams } from './use-list-params';
import { useSearchParam } from './use-search-param';
import { useTabParam } from './use-tab-param';

const inMemoryRouter = (entry: string) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={[entry]}>{children}</MemoryRouter>;
  };

/** Like the shell: a data router, which renders its locations in a transition. */
const inDataRouter = (entry: string) =>
  function Wrapper({ children }: { children: ReactNode }) {
    const router = createMemoryRouter([{ path: '*', element: children }], {
      initialEntries: [entry],
    });
    return <RouterProvider router={router} />;
  };

const useAll = () => ({
  a: useSearchParam('a'),
  b: useSearchParam('b'),
  tab: useTabParam(['overview', 'logs']),
  list: useListParams({ filters: ['status'] }),
  location: useLocation(),
  navigate: useNavigate(),
});

/** One event handler, and whatever the router does because of it. */
const inEvent = (handler: () => void) =>
  act(async () => {
    handler();
    await Promise.resolve();
  });

describe.each([
  ['a MemoryRouter', inMemoryRouter],
  ['a data router', inDataRouter],
])('writing the URL below %s', (_, at) => {
  it('keeps every write of one event, whichever hooks they come from', async () => {
    const { result } = renderHook(useAll, { wrapper: at('/x?a=0&q=old#top') });
    await inEvent(() => {
      result.current.a[1]('');
      result.current.b[1]('2');
      result.current.tab[1]('logs');
      result.current.list.setSearch('web');
      result.current.list.filters.status.onValueChange('up');
    });
    expect(result.current.location).toMatchObject({
      search: '?q=web&b=2&tab=logs&status=up',
      hash: '#top',
    });
  });

  it('does not bring back params a link has cleared', async () => {
    const { result } = renderHook(useAll, { wrapper: at('/x') });
    await inEvent(() => result.current.list.setSearch('edge'));
    await inEvent(() => void result.current.navigate('/x'));
    expect(result.current.location.search).toBe('');
    await inEvent(() => result.current.list.filters.status.onValueChange('up'));
    expect(result.current.location.search).toBe('?status=up');
  });

  it('forgets a write that a navigation in the same event replaced', async () => {
    const { result } = renderHook(useAll, { wrapper: at('/x') });
    await inEvent(() => {
      result.current.a[1]('1');
      void result.current.navigate('/y');
    });
    await inEvent(() => result.current.b[1]('2'));
    expect(result.current.location).toMatchObject({ pathname: '/y', search: '?b=2' });
  });
});

describe('writing the URL while an earlier write is rendered', () => {
  it('builds on the later write until that one is rendered too', () => {
    // A router that renders each location when the test says so.
    const sent: Path[] = [];
    const navigator = {
      createHref: (to: To) => (typeof to === 'string' ? to : createPath(to)),
      go: () => {},
      push: () => {},
      replace: (to: To) => void sent.push(to as Path),
    };
    let location: Partial<Location> = { pathname: '/x', search: '', key: 'start' };
    const { result, rerender } = renderHook(useAll, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <Router navigator={navigator} location={location}>
          {children}
        </Router>
      ),
    });
    const show = (search: string, key: string) => {
      location = { pathname: '/x', search, key };
      rerender();
    };

    result.current.a[1]('1');
    result.current.b[1]('2');
    show('?a=1', 'first');
    result.current.list.setSearch('web');
    expect(sent.map((to) => to.search)).toEqual(['?a=1', '?a=1&b=2', '?a=1&b=2&q=web']);

    show('?a=1&b=2&q=web', 'last');
    show('', 'link');
    result.current.b[1]('3');
    expect(sent.at(-1)?.search).toBe('?b=3');
  });
});
