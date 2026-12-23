import type { Application, Service } from '@oakestra/api';
import { servicesByApplicationQuery, useOakestraApi } from '@oakestra/dashboard-sdk';
import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { applicationHealth, type ApplicationHealth } from '../applications/health';
import {
  LIST_REFRESH_MS,
  summarizeInstances,
  type ClusterLookup,
  type InstanceSummary,
} from '../services/status';
import { useClusters } from '../use-clusters';
import { useMyApplications } from '../use-my-applications';
import { attentionItems, type AttentionItem } from './attention';

export interface OverviewData {
  applications: readonly Application[];
  services: readonly Service[];
  instances: InstanceSummary;
  attention: readonly AttentionItem[];
  /** Undefined for an application whose services are still loading or could not be loaded. */
  healthById: ReadonlyMap<string, ApplicationHealth | undefined>;
  /** The profile or the application list is still loading. */
  applicationsLoading: boolean;
  /** Also some application's services are still loading. */
  servicesLoading: boolean;
  /** The profile or the application list could not be loaded. */
  error: Error | null;
  retry: () => void;
  /**
   * Applications whose services could not be loaded, by id. The numbers above leave them out, so
   * no widget may call things complete or healthy while there are any.
   */
  missingServices: ReadonlySet<string>;
  /** The last refresh of some services failed, so what is shown for them is older. */
  outdated: boolean;
  servicesError: Error | null;
  retryServices: () => void;
}

const NO_APPLICATIONS: readonly Application[] = [];

type ServiceLists = readonly (Service[] | undefined)[];

function computeSummary(
  list: readonly Application[],
  serviceLists: ServiceLists,
  clusters: ClusterLookup,
) {
  const entries = list.map((application, index) => ({
    application,
    services: serviceLists[index] ?? [],
  }));
  const services = entries.flatMap((entry) => entry.services);
  return {
    services,
    instances: summarizeInstances(
      services.flatMap((service) => service.instance_list),
      clusters,
    ),
    attention: attentionItems(entries),
    healthById: new Map(
      list.map((application, index) => {
        const data = serviceLists[index];
        return [application._id, data ? applicationHealth(data, clusters) : undefined] as const;
      }),
    ),
  };
}

let lastSummary:
  | {
      list: readonly Application[];
      serviceLists: ServiceLists;
      clusters: ClusterLookup;
      summary: ReturnType<typeof computeSummary>;
    }
  | undefined;

/**
 * Each widget calls useOverviewData on its own, so without this every finished query would walk
 * all services five times. The widgets get the same data references, so one result does for all.
 */
function summarize(
  list: readonly Application[],
  serviceLists: ServiceLists,
  clusters: ClusterLookup,
) {
  const last = lastSummary;
  if (
    last?.list === list &&
    last.clusters === clusters &&
    last.serviceLists.length === serviceLists.length &&
    last.serviceLists.every((services, index) => services === serviceLists[index])
  ) {
    return last.summary;
  }
  const summary = computeSummary(list, serviceLists, clusters);
  lastSummary = { list, serviceLists, clusters, summary };
  return summary;
}

/**
 * Data for all overview widgets of this package. Each widget calls it on its own; the queries are
 * the platform ones the application pages use, so together they cost one round of requests.
 */
export function useOverviewData(): OverviewData {
  const api = useOakestraApi();
  const { applications, isPending, error, retry } = useMyApplications();
  const clusters = useClusters();
  const list = applications.data ?? NO_APPLICATIONS;

  // `combine` reruns only when a services query, `list` or the clusters change, not on every render
  // of each widget, which matters once there are many applications with many instances.
  const combine = useCallback(
    (results: UseQueryResult<Service[]>[]) => ({
      ...summarize(
        list,
        results.map((query) => query.data),
        clusters,
      ),
      servicesPending: results.some((query) => query.isPending),
      failedQueries: results.map((query) => query.isError && query.data === undefined),
      outdated: results.some((query) => query.isError && query.data !== undefined),
      servicesError: results.find((query) => query.isError)?.error ?? null,
      retryServices: () => {
        for (const query of results) if (query.isError) void query.refetch();
      },
    }),
    [list, clusters],
  );
  // The API has no "all my services" endpoint for non-admins, so fetch per application.
  const { servicesPending, failedQueries, ...summary } = useQueries({
    queries: list.map((application) => ({
      ...servicesByApplicationQuery(api, application._id),
      refetchInterval: LIST_REFRESH_MS,
      // One failed round would toast once per application.
      meta: { silent: true },
    })),
    combine,
  });

  const missingServices = useMemo(
    () => new Set(list.filter((_, index) => failedQueries[index]).map(({ _id }) => _id)),
    [list, failedQueries],
  );

  return {
    applications: list,
    ...summary,
    missingServices,
    applicationsLoading: isPending,
    servicesLoading: isPending || servicesPending,
    error,
    retry,
  };
}
