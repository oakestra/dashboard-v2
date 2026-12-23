import type { AddonClient } from '@oakestra/dashboard-sdk';
import { queryOptions, type QueryKey } from '@tanstack/react-query';
import { z } from 'zod';

/**
 * What the addon's own backend stores under `GET` and `PUT /settings` (below
 * `/addon-assets/__NAME__/api`). It is found through `backend` in vite.config.ts during development
 * and API_UPSTREAM of the UI container in a deployment. Without one the settings page shows the
 * error.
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

// Clusters come from the SDK's `clustersQuery` instead, which shares the shell's cache entry. For a
// path with an id, pass its segments (`client.get(['pools', id])`): each one is encoded.
export const settingsQuery = (client: AddonClient, queryKey: QueryKey) =>
  queryOptions({
    queryKey,
    queryFn: ({ signal }) => client.get('/settings', { signal, schema: settingsSchema }),
  });
