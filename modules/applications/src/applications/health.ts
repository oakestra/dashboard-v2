import { plural } from '@oakestra/ui';
import type { Service } from '@oakestra/api';

import {
  instanceState,
  isAbnormalTone,
  serviceState,
  summarizeInstances,
  type ClusterLookup,
  type InstanceSummary,
  type StatusTone,
} from '../services/status';

export interface ApplicationHealth {
  tone: StatusTone;
  label: string;
  /** Based on the last report of a cluster that stopped reporting. */
  stale: boolean;
  services: {
    total: number;
    /** Services with at least one instance known to run. */
    running: number;
    /** Services whose one-shot instances have all finished. */
    completed: number;
    /** Services nobody deployed. */
    undeployed: number;
  };
  instances: InstanceSummary;
}

/**
 * `Down` when something should run and nothing does, `Degraded` when part of it does. Undeployed
 * services and last known states from a silent cluster don't count as failures and stay neutral.
 */
function rate(services: readonly Service[], clusters: ClusterLookup) {
  const states = services.map((service) => {
    const { kind, tone } = serviceState(service);
    const { total, running, completed, pending, failed, stale, other } = summarizeInstances(
      service.instance_list,
      clusters,
    );
    // `pending` counts what is starting and what is stopping, which only the tone tells apart.
    const deploying =
      tone === 'info' ||
      service.instance_list.some((instance) => {
        const state = instanceState(instance, clusters);
        return state.tone === 'info' && !state.stale;
      });
    return {
      running: running > 0,
      completed: total > 0 && completed === total,
      deploying,
      stopping: !deploying && (kind === 'pending' || pending > 0),
      // A crash reported before the cluster went silent is last known too, a failed placement not.
      broken: failed > 0 || kind === 'unplaced' || (isAbnormalTone(tone) && stale === 0),
      stale: stale > 0,
      unknown: other > 0,
      undeployed: kind === 'not-deployed',
    };
  });
  const any = (key: keyof (typeof states)[number]) => states.some((state) => state[key]);
  const all = (key: keyof (typeof states)[number]) => states.every((state) => state[key]);
  const as = (tone: StatusTone, label: string, stale = false) => ({ tone, label, stale });

  const verdict = () => {
    if (services.length === 0) return as('neutral', 'Empty');
    if (any('running') && any('broken')) return as('warning', 'Degraded');
    if (any('deploying')) return as('info', 'Deploying');
    // Some of it may still run on the silent cluster, so it is not known to be down.
    if (any('broken')) return any('stale') ? as('warning', 'Degraded') : as('destructive', 'Down');
    if (any('stale')) {
      return as('neutral', any('running') ? 'Partly last known' : 'Last known', true);
    }
    if (any('unknown')) return as('neutral', any('running') ? 'Partly unknown' : 'Unknown');
    if (any('stopping') && !any('running')) return as('neutral', 'Stopping');
    if (all('undeployed')) return as('neutral', 'Not deployed');
    if (any('undeployed')) return as('neutral', 'Partly deployed');
    return any('running') ? as('success', 'Healthy') : as('success', 'Completed');
  };
  return {
    verdict: verdict(),
    running: states.filter((state) => state.running).length,
    completed: states.filter((state) => state.completed).length,
    undeployed: states.filter((state) => state.undeployed).length,
  };
}

/** One badge and its counts for all services of an application. */
export function applicationHealth(
  services: readonly Service[],
  clusters: ClusterLookup,
): ApplicationHealth {
  const { verdict, ...counts } = rate(services, clusters);
  return {
    ...verdict,
    services: { total: services.length, ...counts },
    instances: summarizeInstances(
      services.flatMap((service) => service.instance_list),
      clusters,
    ),
  };
}

/**
 * "3 of 4 services running", or just "4 services" when none was ever deployed. Counts services,
 * because one that was never placed has no instances to count.
 */
export function describeServiceCounts({ services, instances }: ApplicationHealth): string {
  const { total, running, completed, undeployed } = services;
  const expected = total - completed;
  return [
    undeployed === total
      ? plural(total, 'service')
      : expected > 0
        ? `${running} of ${plural(expected, 'service')} running`
        : undefined,
    completed > 0
      ? expected > 0
        ? `${completed} completed`
        : `${plural(completed, 'service')} completed`
      : undefined,
    instances.stale > 0 ? `${plural(instances.stale, 'instance')} last known` : undefined,
  ]
    .filter((part) => part !== undefined)
    .join(', ');
}
