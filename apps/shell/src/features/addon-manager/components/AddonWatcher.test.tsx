import { http, HttpResponse } from '@oakestra/mocks';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { addonManagerModule } from '..';
import { mockServer, TEST_ADDONS_MANAGER_URL, TEST_MARKETPLACE_URL } from '../../../test/msw';
import { renderApp } from '../../../test/render';
import { profileModule } from '../../profile';

vi.mock('../api/polling', () => ({
  INSTALLED_POLL_MS: 30,
  INSTALLED_IDLE_POLL_MS: 30,
  STUCK_AFTER_MS: 60_000,
  CRASH_WATCH_MS: 60_000,
  OPERATION_MAX_AGE_MS: 60_000,
  REVIEW_POLL_MS: 30,
  REVIEW_IDLE_POLL_MS: 30,
  REVIEW_SLOW_AFTER_MS: 60_000,
}));

const STORAGE_KEY = 'oakestra.addon-operations:Admin';

afterEach(() => window.sessionStorage.clear());

describe('AddonWatcher', () => {
  it.each(['install', 'review'])(
    'stops following an old %s while the backend is unreachable',
    async (kind) => {
      let requests = 0;
      const down = () => {
        requests += 1;
        return HttpResponse.text('down', { status: 502 });
      };
      mockServer.use(
        http.get(TEST_ADDONS_MANAGER_URL, down),
        http.get(`${TEST_MARKETPLACE_URL}/:id`, down),
      );
      // Eight seconds of its time are left, enough to see the polling start on a busy machine.
      const since = Date.now() - 52_000;
      window.sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify([{ kind, id: 'x', name: 'x', since }]),
      );
      renderApp({ modules: [profileModule, addonManagerModule], route: '/profile' });
      await screen.findByRole('heading', { name: 'Profile' });
      await waitFor(() => expect(requests).toBeGreaterThan(1), { timeout: 10_000 });

      await waitFor(() => expect(window.sessionStorage.getItem(STORAGE_KEY)).toBe('[]'), {
        timeout: 15_000,
      });
      // One request may still have been on its way.
      const after = requests;
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(requests - after).toBeLessThanOrEqual(1);
    },
  );
});
