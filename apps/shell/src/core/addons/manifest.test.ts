import { describe, expect, it, vi } from 'vitest';

import { fetchAddonManifest } from './manifest';

const URL_ = 'http://shell/addon-assets/flops/mf-manifest.json';
const body = {
  metaData: { remoteEntry: { name: 'remoteEntry-abc.js', path: '' } },
  exposes: [],
  shared: [],
};

const load = (signal = new AbortController().signal) => fetchAddonManifest(URL_, signal);

function answer(response: Response | Error) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() =>
      response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
    );
}

describe('fetchAddonManifest', () => {
  it('reads the entry file and what the build says about itself, past the HTTP cache', async () => {
    const oakestra = { contract: 1, sdk: '^0.1.1' };
    const fetch = answer(Response.json({ ...body, oakestra }));
    await expect(load()).resolves.toEqual({
      codeUrl: 'http://shell/addon-assets/flops/remoteEntry-abc.js',
      build: { contract: 1, sdk: '^0.1.1' },
    });
    expect(fetch.mock.calls[0]![1]).toMatchObject({ cache: 'no-cache' });
  });

  it('accepts a build without the oakestra block and an entry in a folder', async () => {
    const metaData = { remoteEntry: { name: 'entry.js', path: 'assets' } };
    answer(Response.json({ ...body, metaData }));
    await expect(load()).resolves.toEqual({
      codeUrl: 'http://shell/addon-assets/flops/assets/entry.js',
      build: undefined,
    });
  });

  it.each([
    ['an HTTP error', () => new Response('', { status: 502 }), 'unreachable'],
    ['a network error', () => new TypeError('Failed to fetch'), 'unreachable'],
    ['an HTML page', () => new Response('<!doctype html>'), 'invalid'],
    ['JSON that is no manifest', () => Response.json({ message: 'nope' }), 'invalid'],
    [
      'an unusable range',
      () => Response.json({ ...body, oakestra: { contract: 1, sdk: 'latest please' } }),
      'invalid',
    ],
  ])('reports %s', async (_case, response, reason) => {
    answer(response());
    await expect(load()).rejects.toMatchObject({ name: 'AddonLoadError', reason });
  });

  it('passes on why it was aborted', async () => {
    const controller = new AbortController();
    const reason = new Error('took too long');
    controller.abort(reason);
    answer(new TypeError('aborted'));
    await expect(load(controller.signal)).rejects.toBe(reason);
  });
});
