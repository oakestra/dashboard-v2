import { createMockSession, http, HttpResponse } from '@oakestra/mocks';
import { useCurrentUser } from '@oakestra/dashboard-sdk';
import { useQuery } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { REFRESH_TOKEN_KEY } from '../../core/auth/session';
import { authModule } from './index';
import { profileModule } from '../profile';
import { mockServer, mockStore, TEST_API_URL } from '../../test/msw';
import { renderApp, type RenderAppResult } from '../../test/render';

const modules = [
  authModule,
  profileModule,
  { id: 'overview', label: 'Overview', routes: [{ index: true, element: <h1>Start</h1> }] },
];

/** What this tab sees when another one logs in: the new token in storage, and an event. */
function logInElsewhere(username: string): void {
  const { refreshToken } = createMockSession(mockStore, { username });
  window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  act(() => {
    window.dispatchEvent(
      new StorageEvent('storage', { key: REFRESH_TOKEN_KEY, newValue: refreshToken }),
    );
  });
}

const urlOf = ({ router }: RenderAppResult) => {
  const { pathname, search, hash } = router.state.location;
  return pathname + search + hash;
};

const usernameOf = ({ services }: RenderAppResult) => services.auth.store.getState().user?.username;

beforeEach(() => window.localStorage.clear());

describe('the session changes in another tab', () => {
  it('drops the data and the page of the previous user when someone else logs in', async () => {
    const app = renderApp({ modules, route: '/profile' });
    await screen.findByRole('heading', { name: 'Profile' });
    const { queryClient } = app.services;
    queryClient.setQueryData(['platform', 'users', 'list'], ['data of Admin']);

    logInElsewhere('bob');

    expect(await screen.findByRole('heading', { name: 'Start' })).toBeVisible();
    expect(usernameOf(app)).toBe('bob');
    expect(urlOf(app)).toBe('/');
    await waitFor(() =>
      expect(queryClient.getQueryData(['platform', 'users', 'list'])).toBeUndefined(),
    );
  });

  it('refetches what the start page shows when that was open already', async () => {
    function Owner() {
      const user = useCurrentUser()?.username;
      const { data } = useQuery({
        queryKey: ['owner'],
        queryFn: () => Promise.resolve(user ?? 'nobody'),
        staleTime: Infinity,
      });
      return <p>Data of {data}</p>;
    }
    const start = {
      id: 'overview',
      label: 'Overview',
      routes: [{ index: true, element: <Owner /> }],
    };
    renderApp({ modules: [authModule, start], route: '/' });
    await screen.findByText('Data of Admin');

    logInElsewhere('bob');

    expect(await screen.findByText('Data of bob')).toBeVisible();
  });

  it('keeps the page when the same user logs in again', async () => {
    const app = renderApp({ modules, route: '/profile?tab=x' });
    await screen.findByRole('heading', { name: 'Profile' });
    app.services.queryClient.setQueryData(['cached'], 'kept');
    const refreshed = vi.spyOn(app.services.auth.store, 'setState');

    logInElsewhere('Admin');

    await waitFor(() => expect(refreshed).toHaveBeenCalled());
    expect(urlOf(app)).toBe('/profile?tab=x');
    expect(app.services.queryClient.getQueryData(['cached'])).toBe('kept');
  });

  it('leaves the login page for the page that asked for the login', async () => {
    const app = renderApp({ modules, route: '/login?redirectTo=/profile%23email', user: null });
    await screen.findByRole('heading', { name: 'Log in' });

    logInElsewhere('alice');

    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeVisible();
    expect(urlOf(app)).toBe('/profile#email');
  });

  it('remembers the whole URL when the session ends', async () => {
    const app = renderApp({ modules, route: '/profile?tab=x#email' });
    await screen.findByRole('heading', { name: 'Profile' });

    act(() => app.services.auth.logout('expired'));

    await screen.findByRole('heading', { name: 'Log in' });
    expect(new URLSearchParams(app.router.state.location.search).get('redirectTo')).toBe(
      '/profile?tab=x#email',
    );
  });
});

it('keeps the page when a search param changes while the token cannot be refreshed', async () => {
  const app = renderApp({ modules, route: '/profile' });
  await screen.findByRole('heading', { name: 'Profile' });
  const expiring = createMockSession(mockStore, { accessTokenTtlSeconds: 10 });
  app.services.auth.login({ token: expiring.accessToken, refresh_token: expiring.refreshToken });
  mockServer.use(http.post(`${TEST_API_URL}/auth/refresh`, () => HttpResponse.error()));

  await act(() => app.router.navigate('/profile?q=a'));

  expect(urlOf(app)).toBe('/profile?q=a');
  expect(screen.getByRole('heading', { name: 'Profile' })).toBeVisible();
});
