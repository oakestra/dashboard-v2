import { describe, expect, it } from 'vitest';

import { createOakestraClient } from '../client.ts';
import { markSessionAlive } from '../errors.ts';
import { createOakestraApi } from './index.ts';

function apiAnswering(respond: () => Response | Promise<Response>) {
  return createOakestraApi(
    createOakestraClient({ baseUrl: 'http://api.test/api', fetch: async () => respond() }),
  );
}

const html = () =>
  new Response('<!doctype html><title>Some other site</title>', {
    headers: { 'Content-Type': 'text/html' },
  });

describe('failures of the system-manager client', () => {
  it('reports a 200 that is not JSON as an invalid response, not as a connection problem', async () => {
    await expect(apiAnswering(html).clusters.list()).rejects.toMatchObject({
      kind: 'invalid-response',
      code: 'invalid_response',
      status: 200,
      method: 'GET',
      path: '/clusters/',
      message: 'The Oakestra API returned data in an unexpected format.',
    });
  });

  it('accepts any body of a successful request without a result', async () => {
    const api = apiAnswering(() => new Response('deleted'));
    await expect(api.services.delete('s1')).resolves.toBeUndefined();
    await expect(api.users.update('alice', { email: 'a@b.c' })).resolves.toBeUndefined();
  });

  it('calls only a failed fetch a network error', async () => {
    const offline = apiAnswering(() => Promise.reject(new TypeError('Failed to fetch')));
    await expect(offline.clusters.list()).rejects.toMatchObject({ kind: 'network', status: 0 });

    const bug = new Error('a bug in a fetch wrapper');
    await expect(apiAnswering(() => Promise.reject(bug)).clusters.list()).rejects.toBe(bug);
  });

  it('carries over that the session survived a 401', async () => {
    const refused = () => new Response(null, { status: 401 });
    await expect(
      apiAnswering(() => markSessionAlive(refused())).clusters.list(),
    ).rejects.toMatchObject({
      status: 401,
      sessionAlive: true,
      message: 'You do not have permission to do this.',
    });

    const error = await apiAnswering(refused)
      .clusters.list()
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 401, sessionAlive: undefined });
    expect(error).toHaveProperty('message', 'Your session has expired. Please log in again.');
  });
});
