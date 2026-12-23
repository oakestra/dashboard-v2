import { clusterReportState, type Cluster } from './models/cluster.ts';
import type { Instance, Service } from './models/service.ts';

/**
 * Same five meanings as `StatusTone` in `@oakestra/ui`. `@oakestra/api` may not import the UI
 * package, so the union is repeated here and the applications module checks at compile time that
 * the two stay equal.
 */
export type StatusTone = 'success' | 'warning' | 'destructive' | 'info' | 'neutral';

/**
 * Statuses a scheduler is still working on. Anything else (RUNNING, FAILED, COMPLETED,
 * NoActiveClusterWithCapacity, ...) is final until the user acts, so unknown values are not
 * polled: a status we never heard of must not keep a tab hammering the API forever.
 */
const TRANSITIONAL = new Set([
  'REQUESTED',
  'SCHEDULED',
  'CLUSTER_SCHEDULED',
  'NODE_SCHEDULED',
  'INSTANTIATION',
  'CREATED',
  'CREATING',
  'DEPLOYING',
  'STARTING',
  'UNDEPLOY_REQUESTED',
  'TERMINATING',
]);

export function isTransitionalStatus(status: string | undefined): boolean {
  return status !== undefined && TRANSITIONAL.has(status.toUpperCase());
}

export interface StatusDescription {
  tone: StatusTone;
  label: string;
  /** Tooltip or sub-line; empty when the label says it all. */
  hint: string;
  /** The state is changing right now, so the badge pulses. */
  pulse: boolean;
}

const SCHEDULING = new Set(['SCHEDULED', 'CLUSTER_SCHEDULED', 'NODE_SCHEDULED']);
const STARTING = new Set(['INSTANTIATION', 'CREATED', 'CREATING', 'DEPLOYING', 'STARTING']);
const STOPPING = new Set(['UNDEPLOY_REQUESTED', 'TERMINATING']);

interface PlacementFailure {
  label: string;
  hint: string;
  /** From a cluster's own scheduler: the root already chose a cluster, no worker took it. */
  worker?: boolean;
}

/**
 * The scheduler's negative results (`NegativeSchedulingStatus` in oakestra_utils), keyed without
 * case and underscores: the service shows `NoActiveClusterWithCapacity` and `TargetCluster*`
 * in camel case but `NO_WORKER_CAPACITY` in screaming snake case, and older fixtures mix both.
 * An explicit list instead of a `NO` prefix, which would also match `NODE_SCHEDULED`.
 */
const PLACEMENT_FAILURES: Record<string, PlacementFailure> = {
  TARGETCLUSTERNOTFOUND: {
    label: 'Target cluster not found',
    hint: 'The cluster named in the service constraints does not exist',
  },
  TARGETCLUSTERNOTACTIVE: {
    label: 'Target cluster not active',
    hint: 'The cluster named in the service constraints is not reporting',
  },
  TARGETCLUSTERNOCAPACITY: {
    label: 'Target cluster full',
    hint: 'The cluster named in the service constraints cannot fit this service',
  },
  NOACTIVECLUSTERWITHCAPACITY: {
    label: 'No capacity',
    hint: "No active cluster can fit this service's requirements",
  },
  NOGPUCAPACITY: {
    label: 'No GPU capacity',
    hint: 'No active cluster has enough GPUs with the requested free VRAM',
  },
  NOWORKERCAPACITY: {
    label: 'No capacity',
    hint: 'The chosen cluster has no worker with enough free resources',
    worker: true,
  },
  NOQUALIFIEDWORKERFOUND: {
    label: 'No suitable worker',
    hint: 'No worker in the chosen cluster meets the service requirements',
    worker: true,
  },
  NONODEFOUND: {
    label: 'No node found',
    hint: 'The chosen cluster has no node to run this service',
    worker: true,
  },
};

function placementFailure(status: string): PlacementFailure | undefined {
  return PLACEMENT_FAILURES[status.toUpperCase().replaceAll('_', '')];
}

/** The scheduler could not place the service anywhere (as opposed to a deploy that crashed). */
export function isPlacementFailure(status: string | undefined): boolean {
  return status !== undefined && placementFailure(status) !== undefined;
}

/** A placement failure reported by a cluster rather than by the root scheduler. */
export function isWorkerPlacementFailure(status: string | undefined): boolean {
  return status !== undefined && placementFailure(status)?.worker === true;
}

/**
 * The scheduler leaves this text behind on services it has long given up on, where it would
 * contradict the failure right next to it.
 */
const SCHEDULER_PLACEHOLDER = 'Waiting for scheduling decision';

/** `status_detail` when it says something, so without the scheduler's leftover placeholder. */
export function schedulerDetail(detail: string | undefined): string | undefined {
  return detail && detail !== SCHEDULER_PLACEHOLDER ? detail : undefined;
}

/**
 * The one place backend service and instance states become tone, label and hint. `detail` is the
 * backend's `status_detail`, used as the hint of failures.
 */
export function describeStatus(status: string | undefined, detail?: string): StatusDescription {
  if (!status) return { tone: 'neutral', label: 'Not deployed', hint: '', pulse: false };
  const upper = status.toUpperCase();
  const make = (tone: StatusTone, label: string, hint = '', pulse = false): StatusDescription => ({
    tone,
    label,
    hint,
    pulse,
  });

  if (upper === 'RUNNING') return make('success', 'Running');
  if (upper === 'COMPLETED') return make('success', 'Completed', 'Finished (one-shot service)');
  if (upper === 'REQUESTED') return make('info', 'Requested', 'Waiting for the scheduler', true);
  if (SCHEDULING.has(upper)) return make('info', 'Scheduling', '', true);
  if (STARTING.has(upper)) return make('info', 'Starting', '', true);
  if (STOPPING.has(upper)) return make('neutral', 'Stopping', '', true);
  if (upper === 'DEAD') return make('destructive', 'Crashed', schedulerDetail(detail));
  if (upper === 'FAILED' || upper.includes('ERROR')) {
    return make('destructive', 'Failed', schedulerDetail(detail));
  }
  const placement = placementFailure(status);
  if (placement) return make('warning', placement.label, placement.hint);
  return make('neutral', status);
}

/** Whether `describeStatus` has a label for the status. */
function isKnownStatus(status: string): boolean {
  const upper = status.toUpperCase();
  return (
    upper === 'RUNNING' ||
    upper === 'COMPLETED' ||
    isTransitionalStatus(status) ||
    isAbnormalTone(describeStatus(status).tone)
  );
}

/**
 * The status that says why a service, or one of its instances, was not placed. The cluster manager
 * writes NO_WORKER_CAPACITY onto the instance, so a service that has other instances running can
 * carry the failure only there.
 */
export function placementFailureStatus(service: Service): string | undefined {
  if (isPlacementFailure(service.status)) return service.status;
  return service.instance_list.find((instance) => isPlacementFailure(instance.status))?.status;
}

export type ServiceStateKind =
  /** No instance and nothing on the way. */
  | 'not-deployed'
  /** Requested, but the scheduler has not answered yet, so there is no instance to show. */
  | 'requested'
  /** An instance is being placed, started or stopped. */
  | 'pending'
  | 'running'
  | 'completed'
  /** The scheduler found no place for the service or for one of its instances. */
  | 'unplaced'
  | 'failed'
  /** A status this version does not know. */
  | 'unknown';

export interface ServiceState extends StatusDescription {
  kind: ServiceStateKind;
  /** The raw status behind the description, undefined when it is `not-deployed`. */
  status: string | undefined;
}

/**
 * What state a service is in. Use this instead of `service.status`: undeploying an instance writes
 * the old status back, so a service without instances can still say RUNNING or NODE_SCHEDULED.
 * Without an instance only REQUESTED and failures count, because the backend sets every later
 * status in the same update that adds the instance.
 */
export function serviceState(service: Service): ServiceState {
  const { status, status_detail: detail } = service;
  const own = describeStatus(status, detail);
  const as = (kind: ServiceStateKind): ServiceState => ({ ...own, kind, status });

  if (isPlacementFailure(status)) return as('unplaced');
  if (own.tone === 'destructive') return as('failed');

  if (service.instance_list.length === 0) {
    if (status?.toUpperCase() === 'REQUESTED') return as('requested');
    // Nothing runs, so an unknown status is most likely a failure.
    if (status && !isKnownStatus(status))
      return { ...as('unknown'), tone: 'warning', hint: detail ?? '' };
    return { ...describeStatus(undefined), kind: 'not-deployed', status: undefined };
  }

  if (isTransitionalStatus(status)) return as('pending');
  const unplaced = placementFailureStatus(service);
  if (unplaced) return { ...describeStatus(unplaced), kind: 'unplaced', status: unplaced };
  if (status?.toUpperCase() === 'COMPLETED') return as('completed');
  return own.tone === 'success' ? as('running') : as('unknown');
}

/**
 * Whether an instance sits on a cluster. A placement failure names the cluster that turned the
 * instance down, which does not make it run there. With `knownClusterIds` an instance on a cluster
 * that is not registered counts as unplaced too.
 */
export function isPlacedInstance(
  instance: Instance,
  knownClusterIds?: { has(clusterId: string): boolean },
): boolean {
  const { cluster_id: clusterId, status } = instance;
  return !!clusterId && !isPlacementFailure(status) && (knownClusterIds?.has(clusterId) ?? true);
}

export function placedInstances(
  service: Service,
  knownClusterIds?: { has(clusterId: string): boolean },
): Instance[] {
  return service.instance_list.filter((instance) => isPlacedInstance(instance, knownClusterIds));
}

export function unplacedInstances(
  service: Service,
  knownClusterIds?: { has(clusterId: string): boolean },
): Instance[] {
  return service.instance_list.filter((instance) => !isPlacedInstance(instance, knownClusterIds));
}

/** Clusters by id, as `instanceState` looks them up. */
export type ClusterLookup = ReadonlyMap<
  string,
  Pick<Cluster, 'active' | 'last_modified_timestamp'>
>;

export function clustersById<C extends { readonly _id: string }>(
  clusters: readonly C[],
): ReadonlyMap<string, C> {
  return new Map(clusters.map((cluster) => [cluster._id, cluster]));
}

export interface InstanceState extends StatusDescription {
  /**
   * The instance sits on a cluster that is not reporting, so its status and figures are the last
   * known ones: never count it as running.
   */
  stale: boolean;
}

/**
 * What state an instance is in, given the clusters. A cluster missing from the lookup (still
 * loading, or removed) does not make an instance stale, otherwise "last known" would flash until
 * the clusters are loaded.
 */
export function instanceState(instance: Instance, clusters: ClusterLookup): InstanceState {
  const cluster = isPlacedInstance(instance) ? clusters.get(instance.cluster_id!) : undefined;
  return {
    ...describeStatus(instance.status, instance.status_detail),
    stale: cluster !== undefined && clusterReportState(cluster) !== 'reporting',
  };
}

/**
 * Worker ids are long hex strings whose tail tells them apart, while a hand-picked short id is
 * shown whole. Both topologies label workers with it.
 */
export function shortWorkerId(workerId: string): string {
  return workerId.length > 10 ? workerId.slice(-6) : workerId;
}

/** `ip:port`, or just the IP when the instance exposes no port. */
export function instanceHost(instance: Instance): string | undefined {
  const { host_ip, host_port } = instance;
  if (!host_ip) return undefined;
  return host_port ? `${host_ip}:${host_port}` : host_ip;
}

/**
 * The scheduler message worth showing for an instance. A running instance keeps its last
 * scheduler message, which next to a green badge would contradict it.
 */
export function instanceProblem(instance: Instance): string | undefined {
  const { status, status_detail } = instance;
  return status_detail && describeStatus(status).tone !== 'success' ? status_detail : undefined;
}

/** Without any history a 0 means "not measured", not "idle". */
export function hasMetrics(instance: Instance): boolean {
  return (
    (instance.cpu_history?.length ?? 0) > 0 ||
    (instance.cpu_percent ?? 0) > 0 ||
    (instance.memory_percent ?? 0) > 0
  );
}

/**
 * Whether an instance's CPU and memory may be shown or added up: a failed instance keeps leftover
 * numbers that look like an idle one's, and a stale one's are out of date.
 */
export function isMeasured(instance: Instance, state: InstanceState): boolean {
  return !state.stale && !isAbnormalTone(state.tone) && hasMetrics(instance);
}

/** Tones that mean something is wrong, as opposed to working, waiting or idle. */
export function isAbnormalTone(tone: StatusTone): tone is 'destructive' | 'warning' {
  return tone === 'destructive' || tone === 'warning';
}

export type ServiceAttention =
  /** The service itself failed or could not be placed. */
  | {
      kind: 'service';
      tone: 'destructive' | 'warning';
      status: string | undefined;
      detail: string | undefined;
    }
  /** The service looks fine but some of its instances failed. */
  | {
      kind: 'instances';
      tone: StatusTone;
      status: string | undefined;
      detail: string | undefined;
      failing: number;
    }
  /** Nothing running and nothing on the way. */
  | { kind: 'undeployed'; tone: 'neutral'; status: undefined; detail: undefined };

/**
 * Whether a service needs a person, and why. The scheduler giving up or a failed service comes
 * first, then failed instances (reported by the first one), then a service nobody deployed. A
 * service that is merely being scheduled needs nothing, it resolves on its own.
 */
export function serviceAttention(service: Service): ServiceAttention | null {
  const state = serviceState(service);
  // A state taken over from an instance is reported below, with how many are affected.
  if (isAbnormalTone(state.tone) && state.status === service.status) {
    return {
      kind: 'service',
      tone: state.tone,
      status: service.status,
      detail: service.status_detail,
    };
  }
  const failing = service.instance_list.filter((instance) =>
    isAbnormalTone(describeStatus(instance.status).tone),
  );
  const worst = failing[0];
  if (worst) {
    return {
      kind: 'instances',
      tone: describeStatus(worst.status, worst.status_detail).tone,
      status: worst.status,
      detail: worst.status_detail,
      failing: failing.length,
    };
  }
  if (state.kind === 'not-deployed') {
    return { kind: 'undeployed', tone: 'neutral', status: undefined, detail: undefined };
  }
  return null;
}

const TONE_RANK: Record<StatusTone, number> = {
  destructive: 4,
  warning: 3,
  info: 2,
  success: 1,
  neutral: 0,
};

/** Sort comparator, worst tone first. */
export function compareTones(a: StatusTone, b: StatusTone): number {
  return TONE_RANK[b] - TONE_RANK[a];
}

export interface InstanceSummary {
  /** The worst tone present (destructive > warning > info > success > neutral); neutral when empty. */
  tone: StatusTone;
  total: number;
  /** Known to run right now, so neither finished nor stale. */
  running: number;
  /** One-shot instances that finished. */
  completed: number;
  pending: number;
  failed: number;
  /** On a cluster that is not reporting, whatever they last said. */
  stale: number;
  other: number;
}

/** Counts instances by state, each one once. */
export function summarizeInstances(
  instances: readonly Instance[],
  clusters: ClusterLookup,
): InstanceSummary {
  const summary: InstanceSummary = {
    tone: 'neutral',
    total: instances.length,
    running: 0,
    completed: 0,
    pending: 0,
    failed: 0,
    stale: 0,
    other: 0,
  };
  for (const instance of instances) {
    const { tone, pulse, stale } = instanceState(instance, clusters);
    if (stale) {
      summary.stale += 1;
      continue;
    }
    if (instance.status?.toUpperCase() === 'COMPLETED') summary.completed += 1;
    else if (tone === 'success') summary.running += 1;
    else if (tone === 'info' || pulse) summary.pending += 1;
    else if (isAbnormalTone(tone)) summary.failed += 1;
    else summary.other += 1;
    if (TONE_RANK[tone] > TONE_RANK[summary.tone]) summary.tone = tone;
  }
  return summary;
}
