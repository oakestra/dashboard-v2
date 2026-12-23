import { clustersById, type Cluster } from '@oakestra/api';
import { clustersQuery, useOakestraApi } from '@oakestra/dashboard-sdk';
import { useQuery } from '@tanstack/react-query';

const NO_CLUSTERS: ReadonlyMap<string, Cluster> = new Map();

/**
 * Every cluster by id, for names and for telling which instances are only last known. Empty while
 * the list loads or cannot be loaded: names fall back to ids and nothing counts as stale.
 */
export function useClusters(): ReadonlyMap<string, Cluster> {
  const api = useOakestraApi();
  return useQuery({ ...clustersQuery(api), select: clustersById }).data ?? NO_CLUSTERS;
}
