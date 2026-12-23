import { isApiError, type EventsOptions, type JsonPath, type ServerEvent } from '@oakestra/api';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useAddonClient, type AddonClient } from './addon-client';

export interface AddonEventsOptions<T> extends Pick<
  EventsOptions<T>,
  'query' | 'parse' | 'schema'
> {
  /**
   * Called with every event, in order. To show the events, collect them in state or write them to
   * the query cache.
   */
  onEvent: (event: ServerEvent<T>) => void;
  /**
   * Starts after this event (`Last-Event-ID`), for example the last one of a history loaded before.
   * Read when a stream opens; after that the stream keeps its own place, so a new value here does
   * not reconnect.
   */
  lastEventId?: string;
  /** `false` closes the connection. Defaults to `true`. */
  enabled?: boolean;
}

export interface AddonEvents {
  /**
   * `connecting` until the backend first accepts the stream, `live` while it is open,
   * `reconnecting` between two attempts, `closed` when it is disabled or given up.
   */
  readonly status: 'connecting' | 'live' | 'reconnecting' | 'closed';
  /** Why it is reconnecting or closed; `null` after a regular end of the stream. */
  readonly error: Error | null;
}

const CONNECTING: AddonEvents = { status: 'connecting', error: null };
const CLOSED: AddonEvents = { status: 'closed', error: null };

const FIRST_RETRY_MS = 1_000;
const MIN_RETRY_MS = 100;
const MAX_RETRY_MS = 30_000;

/** Whether trying again can help: the backend is away or busy, rather than refusing. */
function isTransient(error: unknown): boolean {
  return (
    isApiError(error) &&
    (error.kind === 'network' ||
      (error.kind === 'http' &&
        (error.status >= 500 || error.status === 408 || error.status === 429)))
  );
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });
}

interface Subscription<T> {
  latest: { readonly current: AddonEventsOptions<T> & { path: JsonPath } };
  signal: AbortSignal;
  onChange: (state: AddonEvents) => void;
}

async function follow<T>(client: AddonClient, subscription: Subscription<T>): Promise<void> {
  const { latest, signal, onChange } = subscription;
  const { path, query, parse, schema } = latest.current;
  let lastEventId = latest.current.lastEventId ?? '';
  let retryMs = FIRST_RETRY_MS;
  let failures = 0;
  for (;;) {
    let openedAt: number | undefined;
    let error: Error | null = null;
    const onOpen = () => {
      openedAt = Date.now();
      onChange({ status: 'live', error: null });
    };
    try {
      const events = client.events<T>(path, {
        query,
        parse,
        schema,
        signal,
        lastEventId,
        onOpen,
        onResumeState: (state) => {
          lastEventId = state.lastEventId;
          retryMs = Math.max(state.retry ?? retryMs, MIN_RETRY_MS);
        },
      });
      for await (const event of events) {
        failures = 0;
        latest.current.onEvent(event);
      }
      // A 204, which tells the client not to reconnect.
      if (openedAt === undefined) return onChange(CLOSED);
    } catch (caught) {
      if (signal.aborted) return;
      error = caught instanceof Error ? caught : new Error(String(caught));
      if (!isTransient(caught)) {
        // The page shows an ApiError; anything else is a bug, most likely in `onEvent`.
        if (!isApiError(caught)) console.error('[useAddonEvents] closed the stream', caught);
        return onChange({ status: 'closed', error });
      }
    }
    // A proxy may cut a quiet stream every few minutes, which is no failure.
    if (openedAt !== undefined && Date.now() - openedAt > MAX_RETRY_MS) failures = 0;
    onChange({ status: 'reconnecting', error });
    await wait(Math.max(retryMs, Math.min(retryMs * 2 ** failures, MAX_RETRY_MS)), signal);
    if (signal.aborted) return;
    failures += 1;
  }
}

/**
 * Follows a server-sent event stream of the addon's backend for as long as the component is
 * mounted. A dropped or ended connection is opened again with growing delays (starting at the
 * server's `retry:`, if it sent one), resuming after the last event through `Last-Event-ID`. A 4xx
 * answer (except 408 and 429), a 204, data that fails `schema` and an `onEvent` that throws close
 * it for good.
 *
 * ```ts
 * const { status } = useAddonEvents(['runs', runId, 'events'], {
 *   schema: runEventSchema,
 *   onEvent: ({ data }) => setLog((log) => [...log, data]),
 * });
 * ```
 *
 * Another `path` or `query` opens a new stream, from the start or after `lastEventId`. For a stream
 * that is the answer to one request, such as a chat reply, iterate `useAddonClient().events()`
 * instead: it never reconnects.
 */
export function useAddonEvents<T = string>(
  path: JsonPath,
  options: AddonEventsOptions<T> & { parse: 'text' },
): AddonEvents;
export function useAddonEvents<T = unknown>(
  path: JsonPath,
  options: AddonEventsOptions<T>,
): AddonEvents;
export function useAddonEvents<T>(path: JsonPath, options: AddonEventsOptions<T>): AddonEvents {
  const { enabled = true } = options;
  const client = useAddonClient();
  const [state, setState] = useState(CONNECTING);
  const latest = useRef({ ...options, path });
  useLayoutEffect(() => {
    latest.current = { ...options, path };
  });

  // Both are usually written inline, so their content decides whether it is the same stream.
  const target = JSON.stringify([path, options.query]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void follow(client, { latest, signal: controller.signal, onChange: setState });
    return () => {
      controller.abort();
      setState(CONNECTING);
    };
  }, [client, target, enabled]);

  return enabled ? state : CLOSED;
}
