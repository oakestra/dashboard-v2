import { addonQueryKey, type AddonClient, type OakestraApi } from '@oakestra/dashboard-sdk';
import { queryOptions } from '@tanstack/react-query';
import { ADDON_ID } from 'virtual:oakestra-addon';
import { z } from 'zod';

// From the API facade instead of `@oakestra/api`, which is not a dependency of the addon.
export type Cluster = Awaited<ReturnType<OakestraApi['clusters']['list']>>[number];

/**
 * What the addon's own backend stores under `GET` and `PUT /settings` (below
 * `/addon-assets/__NAME__/api`). Until there is one, set API_UPSTREAM of the UI container; in
 * `pnpm dev` of the shell, ADDON_ASSETS. The settings page shows the error until then.
 */
export const settingsSchema = z.object({
  refreshSeconds: z
    .number({ error: 'Enter a number of seconds.' })
    .int('Enter a whole number.')
    .min(10, 'At least 10 seconds.'),
  highlightInactive: z.boolean(),
  contact: z.string().trim().max(80, 'At most 80 characters.'),
});
export type Settings = z.infer<typeof settingsSchema>;

// The shell and all addons share one QueryClient, so the addon id keeps the keys apart. Clusters
// come from the SDK's `clustersQuery` instead, which shares the shell's cache entry and poll.
export const settingsKey = addonQueryKey(ADDON_ID, 'settings');

export const settingsQuery = (client: AddonClient) =>
  queryOptions({
    queryKey: settingsKey,
    queryFn: ({ signal }) => client.get('/settings', { signal, schema: settingsSchema }),
  });
