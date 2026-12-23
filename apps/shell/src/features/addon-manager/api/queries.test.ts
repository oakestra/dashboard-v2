import type { InstalledAddon } from '@oakestra/api';
import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { AddonsAdminApi } from '../../../core/addons/addons-admin';
import { INSTALLED_IDLE_POLL_MS, INSTALLED_POLL_MS, STUCK_AFTER_MS } from './polling';
import { installedAddonsQuery } from './queries';

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

it('polls fast only while an addon is changing, and slowly once it is stuck', async () => {
  let status = 'active';
  const list = () => Promise.resolve([{ _id: 'a1', name: 'analytics', status } as InstalledAddon]);
  const query = installedAddonsQuery({ manager: { list } } as unknown as AddonsAdminApi);
  const client = new QueryClient();
  const nextPoll = async () => {
    await client.fetchQuery({ ...query, staleTime: 0 });
    return (query.refetchInterval as () => number)();
  };

  expect(await nextPoll()).toBe(INSTALLED_IDLE_POLL_MS);

  status = 'installing';
  expect(await nextPoll()).toBe(INSTALLED_POLL_MS);
  vi.advanceTimersByTime(STUCK_AFTER_MS - 1);
  expect(await nextPoll()).toBe(INSTALLED_POLL_MS);
  vi.advanceTimersByTime(1);
  expect(await nextPoll()).toBe(INSTALLED_IDLE_POLL_MS);

  // Another change starts the clock again.
  status = 'disabling';
  expect(await nextPoll()).toBe(INSTALLED_POLL_MS);
  status = 'disabled';
  expect(await nextPoll()).toBe(INSTALLED_IDLE_POLL_MS);
});
