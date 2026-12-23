import {
  isTransitionalStatus,
  serviceState,
  type InstanceSummary,
  type Service,
  type StatusTone as ApiStatusTone,
} from '@oakestra/api';
import type { StatusTone } from '@oakestra/ui';
import { useCallback, useEffect, useRef, useState } from 'react';

// The pure helpers live in @oakestra/api so other packages can share them; this file keeps the
// import path the module already uses.
export {
  clustersById,
  compareTones,
  describeStatus,
  hasMetrics,
  instanceHost,
  instanceProblem,
  instanceState,
  isAbnormalTone,
  isMeasured,
  isPlacementFailure,
  isTransitionalStatus,
  placedInstances,
  placementFailureStatus,
  serviceAttention,
  serviceState,
  summarizeInstances,
  unplacedInstances,
  type ClusterLookup,
  type InstanceState,
  type InstanceSummary,
  type ServiceAttention,
  type StatusDescription,
} from '@oakestra/api';
export type { StatusTone };

// The api package cannot import @oakestra/ui, so its tone union is a copy. Fails to compile when
// either side gains or loses a tone.
type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const _tonesMatch: Equal<ApiStatusTone, StatusTone> = true;
void _tonesMatch;

/** Sort value that puts the worst tone first. */
export function toneOrder(tone: StatusTone): number {
  return (['destructive', 'warning', 'info', 'success', 'neutral'] as const).indexOf(tone);
}

const POLL_MS = 3_000;
/** How long a transition may take before the page stops expecting it. */
export const WAIT_LIMIT_MS = 5 * 60_000;

/** Refresh of a page about one application, service or instance. */
export const DETAIL_REFRESH_MS = 15_000;
/** Refresh of pages that run one services query per application, so a tick stays affordable. */
export const LIST_REFRESH_MS = 30_000;

/** One key per thing the scheduler is working on: a requested service or an instance. */
function transitions(services: readonly Service[]): string[] {
  return services.flatMap((service) => {
    const { kind } = serviceState(service);
    const own =
      kind === 'requested' || kind === 'pending' ? [`${service._id}:${service.status}`] : [];
    const instances = service.instance_list
      .filter((instance) => isTransitionalStatus(instance.status))
      .map(({ instance_number, status }) => `${service._id}:${instance_number}:${status}`);
    return [...own, ...instances];
  });
}

/**
 * `refetchInterval` for service queries: fast while the scheduler works on something, `idleInterval`
 * otherwise, because an instance can crash at any time. Every transition has its own clock, so a
 * stuck one falls back to `idleInterval` without slowing down the next deployment.
 */
export function usePollWhileTransitional(idleInterval: number = DETAIL_REFRESH_MS) {
  const since = useRef<ReadonlyMap<string, number>>(new Map());
  return (query: { state: { data: Service | Service[] | undefined } }): number => {
    const data = query.state.data;
    const services = data === undefined ? [] : Array.isArray(data) ? data : [data];
    const now = Date.now();
    since.current = new Map(
      transitions(services).map((key) => [key, since.current.get(key) ?? now]),
    );
    const recent = [...since.current.values()].some((start) => now - start <= WAIT_LIMIT_MS);
    return recent ? POLL_MS : idleInterval;
  };
}

/**
 * Whether the scheduler has left a request unanswered for `WAIT_LIMIT_MS`. The backend keeps no
 * request time, so the clock starts when the page first sees the request, and again on `restart`.
 */
export function useSchedulerTimeout(waiting: boolean): { timedOut: boolean; restart: () => void } {
  const [round, setRound] = useState(0);
  const [expiredRound, setExpiredRound] = useState<number | null>(null);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setExpiredRound(round), WAIT_LIMIT_MS);
    return () => {
      clearTimeout(timer);
      setExpiredRound(null);
    };
  }, [waiting, round]);
  const restart = useCallback(() => setRound((current) => current + 1), []);
  return { timedOut: waiting && expiredRound === round, restart };
}

/** "3/4 running, 1 last known". Finished one-shot instances are not supposed to run any more. */
export function describeInstanceCounts(summary: InstanceSummary): string {
  const { total, running, completed, pending, failed, stale } = summary;
  if (total > 0 && stale === total) return `${stale} last known`;
  const expected = total - completed;
  return [
    expected > 0 ? `${running}/${expected} running` : undefined,
    pending > 0 ? `${pending} pending` : undefined,
    failed > 0 ? `${failed} failed` : undefined,
    completed > 0 ? `${completed} completed` : undefined,
    stale > 0 ? `${stale} last known` : undefined,
  ]
    .filter((part) => part !== undefined)
    .join(', ');
}

/**
 * The backend says `docker`, the creation form says "Container". Node engines call their runtime
 * for virtual machines `crosvm`.
 */
export function formatVirtualization(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const lower = value.toLowerCase();
  if (lower === 'docker' || lower === 'container') return 'Container';
  if (lower === 'unikernel') return 'Unikernel';
  if (lower === 'crosvm') return 'VM (crosvm)';
  return value;
}
