import { addonQueryKey } from '@oakestra/dashboard-sdk';
import { queryOptions } from '@tanstack/react-query';

import { PROJECTS } from './data';

// The projects are fixtures: a real addon would call its own backend here. They still go through
// a query so pages and the palette share one cache entry, like they would with real data. The
// palette calls it outside React, where useAddonQueryKey() does not work, so it takes the id.
export const projectsQuery = (addonId: string) =>
  queryOptions({
    queryKey: addonQueryKey(addonId, 'projects'),
    queryFn: () => Promise.resolve(PROJECTS),
  });
