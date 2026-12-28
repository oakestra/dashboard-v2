import type { Service } from '@oakestra/api';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  describeInstanceCounts,
  describeStatus,
  isTransitionalStatus,
  summarizeInstances,
  usePollWhileTransitional,
  useSchedulerTimeout,
  WAIT_LIMIT_MS,
} from './status';

function service(status: string | undefined, instances: string[] = [], _id = 's1'): Service {
  return {
    _id,
    status,
    instance_list: instances.map((instance, index) => ({
      instance_number: index,
      status: instance,
    })),
  } as unknown as Service;
}

describe('transitional statuses', () => {
  it.each(['REQUESTED', 'CLUSTER_SCHEDULED', 'NODE_SCHEDULED', 'INSTANTIATION', 'creating'])(
    '%s is transitional',
    (status) => {
      expect(isTransitionalStatus(status)).toBe(true);
      expect(describeStatus(status).tone).toBe('info');
    },
  );

  it.each(['RUNNING', 'FAILED', 'NoActiveClusterWithCapacity', 'SOMETHING_NEW', undefined])(
    '%s is final',
    (status) => {
      expect(isTransitionalStatus(status)).toBe(false);
    },
  );
});

describe('describeStatus', () => {
  it.each([
    ['RUNNING', 'success', 'Running'],
    ['completed', 'success', 'Completed'],
    ['REQUESTED', 'info', 'Requested'],
    ['NODE_SCHEDULED', 'info', 'Scheduling'],
    ['INSTANTIATION', 'info', 'Starting'],
    ['TERMINATING', 'neutral', 'Stopping'],
    ['NoActiveClusterWithCapacity', 'warning', 'No capacity'],
    ['NoWorkerCapacity', 'warning', 'No capacity'],
    ['FAILED', 'destructive', 'Failed'],
    ['SOME_ERROR', 'destructive', 'Failed'],
    ['DEAD', 'destructive', 'Crashed'],
    [undefined, 'neutral', 'Not deployed'],
    ['WHATEVER', 'neutral', 'WHATEVER'],
  ] as const)('%s -> %s / %s', (status, tone, label) => {
    expect(describeStatus(status)).toMatchObject({ tone, label });
  });

  it('uses the status detail as the hint of failures', () => {
    expect(describeStatus('FAILED', 'image pull failed').hint).toBe('image pull failed');
  });
});

describe('describeInstanceCounts', () => {
  it('names what is not running and leaves finished instances out of the total', () => {
    const counts = (...statuses: string[]) =>
      describeInstanceCounts(
        summarizeInstances(service('RUNNING', statuses).instance_list, new Map()),
      );
    expect(counts('RUNNING', 'RUNNING')).toBe('2/2 running');
    expect(counts('RUNNING', 'FAILED', 'REQUESTED')).toBe('1/3 running, 1 pending, 1 failed');
    expect(counts('COMPLETED')).toBe('1 completed');
  });

  it('counts only last known instances as such', () => {
    const silent = new Map([['off', { active: false, last_modified_timestamp: new Date(0) }]]);
    const [a, b] = service('RUNNING', ['RUNNING', 'RUNNING']).instance_list;
    const stale = { ...a!, cluster_id: 'off' };
    expect(describeInstanceCounts(summarizeInstances([stale], silent))).toBe('1 last known');
    expect(describeInstanceCounts(summarizeInstances([stale, b!], silent))).toBe(
      '1/2 running, 1 last known',
    );
  });
});

describe('usePollWhileTransitional', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  const query = (data: Service | Service[] | undefined) => ({ state: { data } });

  it('polls every 3 seconds while something is transitional, slower once it settles', () => {
    const { result } = renderHook(() => usePollWhileTransitional());

    expect(result.current(query([service('RUNNING', ['STARTING'])]))).toBe(3_000);
    // Still polled: a running instance can crash at any time.
    expect(result.current(query([service('RUNNING', ['RUNNING'])]))).toBe(15_000);
  });

  it('accepts a single service, no data and another idle interval', () => {
    const { result } = renderHook(() => usePollWhileTransitional(30_000));

    expect(result.current(query(service('REQUESTED')))).toBe(3_000);
    expect(result.current(query(undefined))).toBe(30_000);
  });

  it('does not expect anything of the status an undeployed service was left with', () => {
    const { result } = renderHook(() => usePollWhileTransitional());

    expect(result.current(query([service('NODE_SCHEDULED')]))).toBe(15_000);
  });

  it('slows down for a stuck service without slowing down a later deployment', () => {
    const { result } = renderHook(() => usePollWhileTransitional());
    const stuck = service('REQUESTED');

    expect(result.current(query([stuck]))).toBe(3_000);
    vi.advanceTimersByTime(WAIT_LIMIT_MS);
    expect(result.current(query([stuck]))).toBe(3_000);
    vi.advanceTimersByTime(1_000);
    expect(result.current(query([stuck]))).toBe(15_000);

    expect(result.current(query([stuck, service('REQUESTED', [], 's2')]))).toBe(3_000);

    // A settled response resets the clock, so the next transition of the same service is new.
    expect(result.current(query([service('RUNNING', ['RUNNING'])]))).toBe(15_000);
    expect(result.current(query([stuck]))).toBe(3_000);
  });
});

describe('useSchedulerTimeout', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('expires while waiting, and starts over on restart and with the next wait', () => {
    const { result, rerender } = renderHook(({ waiting }) => useSchedulerTimeout(waiting), {
      initialProps: { waiting: true },
    });
    const pass = (ms: number) =>
      act(() => {
        vi.advanceTimersByTime(ms);
      });

    pass(WAIT_LIMIT_MS - 1);
    expect(result.current.timedOut).toBe(false);
    pass(1);
    expect(result.current.timedOut).toBe(true);

    act(() => result.current.restart());
    expect(result.current.timedOut).toBe(false);
    pass(WAIT_LIMIT_MS);
    expect(result.current.timedOut).toBe(true);

    rerender({ waiting: false });
    expect(result.current.timedOut).toBe(false);
    rerender({ waiting: true });
    expect(result.current.timedOut).toBe(false);
  });
});
