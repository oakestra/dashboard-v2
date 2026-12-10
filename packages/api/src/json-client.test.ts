import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { isApiError, type ApiError } from './errors.ts';
import { createJsonClient, type JsonClientOptions } from './json-client.ts';

interface Seen {
  method: string;
  url: string;
  accept: string | null;
  contentType: string | null;
  text: string;
}

function setup(
  respond: (request: Request) => Response | Promise<Response>,
  options: Partial<JsonClientOptions> = {},
) {
  const seen: Seen[] = [];
  const client = createJsonClient({
    baseUrl: 'http://dash.test/addon-assets/carbon/api/',
    service: 'carbon',
    ...options,
    fetch: async (request) => {
      seen.push({
        method: request.method,
        url: request.url,
        accept: request.headers.get('Accept'),
        contentType: request.headers.get('Content-Type'),
        text: await request.clone().text(),
      });
      return respond(request);
    },
  });
  return { client, seen };
}

const json = (body: unknown, status = 200, contentType = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': contentType } });

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!isApiError(error)) throw new Error(`expected an ApiError, got ${String(error)}`);
  return error;
}

describe('createJsonClient requests', () => {
  it('builds the URL from base, path and query and sends JSON', async () => {
    const { client, seen } = setup(() => json({ ok: true }, 201));
    await expect(
      client.post('jobs', {
        body: { name: 'x' },
        query: { tag: ['a', 'b'], page: 2, empty: '', none: undefined, nil: null },
        headers: { 'X-Trace': '1' },
      }),
    ).resolves.toEqual({ ok: true });
    expect(seen[0]).toEqual({
      method: 'POST',
      url: 'http://dash.test/addon-assets/carbon/api/jobs?tag=a&tag=b&page=2',
      accept: 'application/json',
      contentType: 'application/json',
      text: '{"name":"x"}',
    });
  });

  it('parses JSON labelled text/html', async () => {
    const { client } = setup(() => json([1, 2], 200, 'text/html'));
    await expect(client.get('/list')).resolves.toEqual([1, 2]);
  });

  it('keeps a body that is not JSON as text', async () => {
    const { client } = setup(() => new Response('plain words', { status: 200 }));
    await expect(client.get('/text')).resolves.toBe('plain words');
  });

  it('returns undefined for 204 and empty bodies, also with a schema', async () => {
    const { client } = setup(() => new Response(null, { status: 204 }));
    await expect(client.delete('/a')).resolves.toBeUndefined();
    await expect(client.delete('/a', { schema: z.object({ id: z.string() }) })).resolves.toBe(
      undefined,
    );

    const empty = setup(() => new Response('', { status: 200 }));
    await expect(empty.client.get('/a')).resolves.toBeUndefined();
  });

  it('gives status and headers through send()', async () => {
    const { client } = setup(() => json({ id: 'a' }, 200, 'application/json; charset=utf-8'));
    const response = await client.send('GET', '/a');
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('application/json');
    expect(response.body).toEqual({ id: 'a' });
  });

  it('passes FormData through without a JSON content type', async () => {
    const { client, seen } = setup(() => json({}));
    const form = new FormData();
    form.set('file', 'content');
    await client.post('/upload', { body: form });
    expect(seen[0]!.contentType).toMatch(/^multipart\/form-data/);
  });

  it('validates with a Standard Schema and returns its output', async () => {
    const schema = z.object({ count: z.coerce.number() });
    const { client } = setup(() => json({ count: '3' }));
    const result = await client.get('/count', { schema });
    expect(result).toEqual({ count: 3 });
  });

  it('turns a schema mismatch into an invalid-response ApiError', async () => {
    const { client } = setup(() => json({ count: 'many' }));
    const error = await failure(client.get('/count', { schema: z.object({ count: z.number() }) }));
    expect(error).toMatchObject({
      kind: 'invalid-response',
      status: 200,
      code: 'invalid_response',
      service: 'carbon',
      method: 'GET',
      path: '/count',
      body: { count: 'many' },
      message: 'The carbon backend returned data in an unexpected format.',
    });
    expect(Array.isArray(error.cause)).toBe(true);
  });
});

describe('createJsonClient errors', () => {
  it('defaults the service to oakestra', async () => {
    const { client } = setup(() => json({ message: 'Nope' }, 403), { service: undefined });
    expect(client.service).toBe('oakestra');
    const error = await failure(client.get('/a'));
    expect(error).toMatchObject({ service: 'oakestra', status: 403, message: 'Nope' });
  });

  it('reads message, code and field errors from the body', async () => {
    const { client } = setup(() =>
      json(
        {
          message: 'Validation failed',
          code: 'validation_failed',
          errors: { name: ['Too short.'] },
        },
        400,
        'text/html',
      ),
    );
    const error = await failure(client.post('/jobs', { body: {} }));
    expect(error).toMatchObject({
      kind: 'http',
      status: 400,
      service: 'carbon',
      code: 'validation_failed',
      message: 'Validation failed',
      fieldErrors: { name: ['Too short.'] },
      method: 'POST',
      path: '/jobs',
    });
  });

  it('reads flask-smorest 422s', async () => {
    const { client } = setup(() =>
      json(
        {
          code: 422,
          status: 'Unprocessable Entity',
          errors: { json: { services: { '0': { image: ['Missing data for required field.'] } } } },
        },
        422,
      ),
    );
    const error = await failure(client.post('/'));
    expect(error.code).toBeUndefined();
    expect(error.fieldErrors).toEqual({ 'services.0.image': ['Missing data for required field.'] });
    expect(error.message).toBe('services[0].image: Missing data for required field.');
  });

  it('reads FastAPI validation errors', async () => {
    const { client } = setup(() =>
      json(
        {
          detail: [
            { loc: ['body', 'limits', 'cpu'], msg: 'Input should be a valid number', type: 'x' },
            { loc: ['query', 'page'], msg: 'Field required', type: 'missing' },
          ],
        },
        422,
      ),
    );
    const error = await failure(client.post('/'));
    expect(error.fieldErrors).toEqual({
      'limits.cpu': ['Input should be a valid number'],
      page: ['Field required'],
    });
    expect(error.message).toBe('limits.cpu: Input should be a valid number page: Field required');
  });

  it('uses the FastAPI detail string as the message', async () => {
    const { client } = setup(() => json({ detail: 'Job not found' }, 404));
    const error = await failure(client.get('/jobs/1'));
    expect(error).toMatchObject({ message: 'Job not found', fieldErrors: undefined });
  });

  it.each([502, 503, 504])('says the backend is not reachable for %i', async (status) => {
    const { client } = setup(() => new Response('<html>Bad Gateway</html>', { status }));
    const error = await failure(client.get('/a'));
    expect(error).toMatchObject({
      status,
      service: 'carbon',
      message: `The carbon backend is not reachable (${status}). It may not be deployed or is currently down.`,
    });
  });

  it('prefers a readable message in a gateway response and honours serviceLabel', async () => {
    const withMessage = setup(() => json({ message: 'Warming up' }, 503));
    expect((await failure(withMessage.client.get('/a'))).message).toBe('Warming up');

    const labelled = setup(() => new Response(null, { status: 502 }), {
      serviceLabel: 'Carbon service',
    });
    expect((await failure(labelled.client.get('/a'))).message).toBe(
      'The Carbon service is not reachable (502). It may not be deployed or is currently down.',
    );
  });

  it('does not call an addon 401 an expired session', async () => {
    const addon = setup(() => new Response(null, { status: 401 }));
    expect(await failure(addon.client.get('/a'))).toMatchObject({
      status: 401,
      service: 'carbon',
      message: 'The carbon backend did not accept your credentials.',
    });

    const oakestra = setup(() => new Response(null, { status: 401 }), { service: 'oakestra' });
    expect((await failure(oakestra.client.get('/a'))).message).toBe(
      'Your session has expired. Please log in again.',
    );
  });

  it('turns a network TypeError into a status 0 ApiError', async () => {
    const cause = new TypeError('Failed to fetch');
    const client = createJsonClient({
      baseUrl: 'http://dash.test/api',
      service: 'marketplace',
      fetch: () => Promise.reject(cause),
    });
    const error = await failure(client.get('/a'));
    expect(error).toMatchObject({
      kind: 'network',
      status: 0,
      service: 'marketplace',
      message: 'Could not reach the marketplace. Check your connection and try again.',
    });
    expect(error.cause).toBe(cause);
  });

  it('rethrows other errors of the fetch function as they are', async () => {
    const bug = new Error('refused');
    const client = createJsonClient({
      baseUrl: 'http://dash.test',
      fetch: () => Promise.reject(bug),
    });
    await expect(client.get('/a')).rejects.toBe(bug);
  });

  it('rethrows an abort untouched', async () => {
    const controller = new AbortController();
    const client = createJsonClient({
      baseUrl: 'http://dash.test',
      fetch: (request) =>
        new Promise((_, reject) => {
          request.signal.addEventListener('abort', () => reject(request.signal.reason as Error));
        }),
    });
    const pending = client.get('/slow', { signal: controller.signal });
    controller.abort();
    const error = await pending.catch((e: unknown) => e);
    expect(isApiError(error)).toBe(false);
    expect(error).toMatchObject({ name: 'AbortError' });

    const custom = new AbortController();
    const reason = new TypeError('gave up');
    custom.abort(reason);
    const already = createJsonClient({
      baseUrl: 'http://dash.test',
      fetch: (request) => Promise.reject(request.signal.reason as Error),
    });
    await expect(already.get('/a', { signal: custom.signal })).rejects.toBe(reason);
  });
});

describe('createJsonClient stream', () => {
  it('returns the raw response without reading it', async () => {
    const { client, seen } = setup(
      () => new Response('data: 1\n\n', { headers: { 'Content-Type': 'text/event-stream' } }),
    );
    const response = await client.stream('/events', {
      query: { since: 5 },
      headers: { Accept: 'text/event-stream' },
    });
    expect(response.bodyUsed).toBe(false);
    await expect(response.text()).resolves.toBe('data: 1\n\n');
    expect(seen[0]).toMatchObject({
      method: 'GET',
      url: 'http://dash.test/addon-assets/carbon/api/events?since=5',
      accept: 'text/event-stream',
    });
  });

  it('throws the same ApiError for a failed stream', async () => {
    const { client } = setup(() => json({ error: 'not_ready', message: 'Not ready' }, 409));
    const error = await failure(client.stream('/events', { method: 'POST', body: { a: 1 } }));
    expect(error).toMatchObject({
      status: 409,
      code: 'not_ready',
      message: 'Not ready',
      service: 'carbon',
      method: 'POST',
    });
  });
});
