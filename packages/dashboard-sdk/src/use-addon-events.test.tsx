import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createFakeBackend,
  createTestHost,
  eventStream,
  json,
  TestHostProvider,
  type EventStream,
} from './testing';
import { useAddonEvents, type AddonEventsOptions } from './use-addon-events';

/** Every connection gets a stream of its own; `answers` replaces the first ones. */
function setup(answers: (() => Response)[] = []) {
  const streams: EventStream[] = [];
  const resumedFrom: (string | null)[] = [];
  const signals: AbortSignal[] = [];
  const backend = createFakeBackend({
    'GET /runs/:id/events': ({ headers, request }) => {
      resumedFrom.push(headers.get('last-event-id'));
      signals.push(request.signal);
      const answer = answers.shift();
      if (answer) return answer();
      const stream = eventStream();
      streams.push(stream);
      return stream.response;
    },
  });
  const testHost = createTestHost({ backend });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestHostProvider testHost={testHost}>{children}</TestHostProvider>
  );
  const onEvent = vi.fn();
  const render = (options: Partial<AddonEventsOptions<unknown>> = {}) =>
    renderHook(
      ({ id, enabled }) => useAddonEvents(['runs', id, 'events'], { onEvent, ...options, enabled }),
      { wrapper, initialProps: { id: 'r 1', enabled: true } },
    );
  return { backend, streams, resumedFrom, signals, onEvent, render };
}

const advance = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('useAddonEvents', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('is live once the stream is open and hands over parsed events', async () => {
    const { streams, onEvent, render, backend } = setup();
    const { result } = render();
    expect(result.current.status).toBe('connecting');
    await advance();
    expect(result.current).toEqual({ status: 'live', error: null });
    expect(backend.calls).toEqual([{ method: 'GET', path: '/runs/r%201/events' }]);

    streams[0]!.send({ done: 1 }, { event: 'progress', id: '7' });
    streams[0]!.send('two\nlines');
    await advance();
    expect(onEvent.mock.calls).toEqual([
      [{ event: 'progress', data: { done: 1 }, id: '7' }],
      [{ event: 'message', data: 'two\nlines', id: '7' }],
    ]);
  });

  it('reconnects after a drop, resuming after the last event', async () => {
    const { streams, resumedFrom, render } = setup();
    const { result } = render();
    await advance();
    streams[0]!.send({}, { id: '7' });
    await advance();
    streams[0]!.fail();
    await advance();
    expect(result.current.status).toBe('reconnecting');
    expect(result.current.error).toMatchObject({ kind: 'network' });
    await advance(1_000);
    expect(result.current).toEqual({ status: 'live', error: null });
    expect(resumedFrom).toEqual([null, '7']);

    streams[1]!.close();
    await advance();
    expect(result.current).toEqual({ status: 'reconnecting', error: null });
  });

  it('starts after a known event and then keeps its own place', async () => {
    const { streams, resumedFrom, render } = setup();
    const options = { lastEventId: '41' };
    const { rerender } = render(options);
    await advance();
    streams[0]!.fail();
    await advance(1_000);
    streams[1]!.send({}, { id: '42' });
    await advance();
    // The history grows with the events, which is no reason to connect again.
    options.lastEventId = '99';
    rerender({ id: 'r 1', enabled: true });
    await advance();
    expect(resumedFrom).toEqual(['41', '41']);
    streams[1]!.fail();
    await advance(1_000);
    expect(resumedFrom).toEqual(['41', '41', '42']);

    rerender({ id: 'r2', enabled: true });
    await advance();
    expect(resumedFrom.at(-1)).toBe('99');
  });

  it('takes id and delay from the server when they come without an event', async () => {
    const quiet = () =>
      new Response('retry: 4000\nid: 7\n\nid: 8\ndata: cut off', {
        headers: { 'Content-Type': 'text/event-stream' },
      });
    const { resumedFrom, onEvent, render } = setup([quiet]);
    render();
    await advance(3_999);
    expect(resumedFrom).toEqual([null]);
    await advance(1);
    expect(resumedFrom).toEqual([null, '7']);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('hands over plain text unparsed when asked to', async () => {
    const { streams, onEvent, render } = setup();
    render({ parse: 'text' });
    await advance();
    streams[0]!.send('1.50');
    await advance();
    expect(onEvent).toHaveBeenCalledWith({ event: 'message', data: '1.50', id: '' });
  });

  it('waits longer after each failure', async () => {
    const down = () => new Response(null, { status: 503 });
    const { resumedFrom, render } = setup([down, down, down]);
    const { result } = render();
    await advance();
    expect(resumedFrom).toHaveLength(1);
    await advance(1_000);
    expect(resumedFrom).toHaveLength(2);
    await advance(1_999);
    expect(resumedFrom).toHaveLength(2);
    await advance(1);
    expect(resumedFrom).toHaveLength(3);
    await advance(4_000);
    expect(result.current.status).toBe('live');
  });

  it('gives up when the backend refuses or has nothing to follow', async () => {
    const refused = setup([() => json({ message: 'Not yours' }, { status: 403 })]);
    const first = refused.render();
    await advance(60_000);
    expect(first.result.current).toMatchObject({
      status: 'closed',
      error: { message: 'Not yours' },
    });
    expect(refused.resumedFrom).toHaveLength(1);

    const finished = setup([() => new Response(null, { status: 204 })]);
    const second = finished.render();
    await advance(60_000);
    expect(second.result.current).toEqual({ status: 'closed', error: null });
    expect(finished.resumedFrom).toHaveLength(1);
  });

  it('closes the connection when disabled or unmounted and follows another path', async () => {
    const { signals, render, backend } = setup();
    const { result, rerender, unmount } = render();
    await advance();
    rerender({ id: 'r2', enabled: true });
    expect(signals[0]!.aborted).toBe(true);
    await advance();
    expect(backend.calls.at(-1)?.path).toBe('/runs/r2/events');
    expect(result.current.status).toBe('live');

    rerender({ id: 'r2', enabled: false });
    expect(result.current.status).toBe('closed');
    expect(signals[1]!.aborted).toBe(true);
    rerender({ id: 'r2', enabled: true });
    expect(result.current.status).toBe('connecting');
    await advance();
    unmount();
    expect(signals[2]!.aborted).toBe(true);
    await advance(60_000);
    expect(signals).toHaveLength(3);
  });
});
