import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { isApiError, markSessionAlive, type ApiError } from './errors.ts';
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

it('carries over that the session survived a 401', async () => {
  const refused = () => new Response(null, { status: 401 });
  const marked = setup(() => markSessionAlive(refused()), { service: 'oakestra' });
  expect(await failure(marked.client.get('/e'))).toMatchObject({ status: 401, sessionAlive: true });
  const plain = setup(refused, { service: 'oakestra' });
  expect((await failure(plain.client.get('/e'))).sessionAlive).toBeUndefined();
});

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

describe('createJsonClient paths', () => {
  it('encodes each segment of an array path', async () => {
    const { client, seen } = setup(() => json({}));
    await client.get(['pools', 'a/b c?d', 7]);
    await client.send('DELETE', ['pools', 'x']);
    expect(seen.map((request) => request.url)).toEqual([
      'http://dash.test/addon-assets/carbon/api/pools/a%2Fb%20c%3Fd/7',
      'http://dash.test/addon-assets/carbon/api/pools/x',
    ]);
  });

  it.each(['', '.', '..'])('refuses the segment "%s", which names another resource', async (id) => {
    const { client, seen } = setup(() => json({}));
    await expect(client.delete(['pools', id])).rejects.toThrow('cannot be a path segment');
    expect(seen).toEqual([]);
  });
});

/** A stream delivering `chunks` one read at a time; without `end` it then stays open. */
function eventResponse(chunks: readonly (string | Uint8Array)[], { end = true } = {}) {
  const encoder = new TextEncoder();
  const state = { cancelled: false };
  const queue = [...chunks];
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = queue.shift();
      if (next !== undefined) {
        controller.enqueue(typeof next === 'string' ? encoder.encode(next) : next);
      } else if (end) controller.close();
    },
    cancel() {
      state.cancelled = true;
    },
  });
  const response = new Response(body, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
  });
  return { response, state };
}

async function collect<T>(events: AsyncIterable<T>): Promise<T[]> {
  const all: T[] = [];
  for await (const event of events) all.push(event);
  return all;
}

describe('createJsonClient events', () => {
  const read = (...chunks: (string | Uint8Array)[]) =>
    collect(setup(() => eventResponse(chunks).response).client.events('/events'));

  it('reads fields, comments, multi-line data and the sticky id and retry', async () => {
    const events = await read(
      ': hello\nretry: 500\nid: 1\n\n',
      'event: progress\ndata: {"done":\ndata: 3}\n\n',
      'id: 2\ndata:[DONE]\nunknown: x\n\n',
      'data\n\n',
      'data: cut off',
    );
    expect(events).toEqual([
      { event: 'progress', data: { done: 3 }, id: '1', retry: 500 },
      { event: 'message', data: '[DONE]', id: '2', retry: 500 },
      { event: 'message', data: '', id: '2', retry: 500 },
    ]);
  });

  it('leaves the data of a text stream as it is', async () => {
    const { client } = setup(
      () => eventResponse(['data: 1.0\n\ndata: true\n\ndata:  5\n\ndata: "a"\n\n']).response,
    );
    const chunks: string[] = [];
    for await (const { data } of client.events('/events', { parse: 'text' })) chunks.push(data);
    expect(chunks).toEqual(['1.0', 'true', ' 5', '"a"']);
  });

  it('accepts every line ending, also split between chunks', async () => {
    const data = (await read('data: 1\r', '\n\r', '\ndata: 2\r\r', 'data: 3\n\n')).map(
      (event) => event.data,
    );
    expect(data).toEqual([1, 2, 3]);
  });

  it('decodes characters split between chunks and drops a BOM', async () => {
    const bytes = new TextEncoder().encode('\uFEFFdata: "\u00fc"\n\n');
    const [event] = await read(bytes.slice(0, 11), bytes.slice(11));
    expect(event?.data).toBe('\u00fc');
  });

  it('asks for an event stream and resumes after an id', async () => {
    let lastEventId: string | null = null;
    const { client, seen } = setup((request) => {
      lastEventId = request.headers.get('Last-Event-ID');
      return eventResponse(['data: 1\n\n']).response;
    });
    const events = await collect(client.events(['runs', 'a b'], { lastEventId: '7' }));
    expect(events).toEqual([{ event: 'message', data: 1, id: '7' }]);
    expect(lastEventId).toBe('7');
    expect(seen[0]).toMatchObject({
      method: 'GET',
      url: 'http://dash.test/addon-assets/carbon/api/runs/a%20b',
      accept: 'text/event-stream',
    });
  });

  it('validates the data of every event', async () => {
    const { client } = setup(() => eventResponse(['data: {"n":"1"}\n\ndata: {}\n\n']).response);
    const events = client.events('/events', { schema: z.object({ n: z.coerce.number() }) });
    expect((await events.next()).value).toMatchObject({ data: { n: 1 } });
    expect(await failure(events.next())).toMatchObject({
      kind: 'invalid-response',
      service: 'carbon',
    });
  });

  it('cancels the request when the consumer stops', async () => {
    const { response, state } = eventResponse(['data: 1\n\n'], { end: false });
    const { client } = setup(() => response);
    for await (const event of client.events('/events')) {
      expect(event.data).toBe(1);
      break;
    }
    expect(state.cancelled).toBe(true);
  });

  it('ends a pending read when the signal aborts', async () => {
    const { response, state } = eventResponse([], { end: false });
    const { client } = setup(() => response);
    const controller = new AbortController();
    let opened!: () => void;
    const open = new Promise<void>((resolve) => (opened = resolve));
    const events = client.events('/events', { signal: controller.signal, onOpen: opened });
    const pending = events.next();
    await open;
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(state.cancelled).toBe(true);
  });

  it('reports a refusal, a broken connection and an answer that is no stream', async () => {
    const refused = setup(() => json({ message: 'Not yours' }, 403));
    expect(await failure(refused.client.events('/e').next())).toMatchObject({
      status: 403,
      message: 'Not yours',
    });

    const broken = setup(
      () =>
        new Response(
          new ReadableStream({ start: (c) => c.error(new TypeError('network error')) }),
          { headers: { 'Content-Type': 'text/event-stream' } },
        ),
    );
    expect(await failure(broken.client.events('/e').next())).toMatchObject({ kind: 'network' });

    const page = setup(() => new Response('<html>', { headers: { 'Content-Type': 'text/html' } }));
    expect(await failure(page.client.events('/e').next())).toMatchObject({
      kind: 'invalid-response',
    });
  });

  it('ends without opening on a 204, the way a server says there is nothing to follow', async () => {
    let opened = false;
    const { client } = setup(() => new Response(null, { status: 204 }));
    expect(await collect(client.events('/e', { onOpen: () => (opened = true) }))).toEqual([]);
    expect(opened).toBe(false);
  });
});
