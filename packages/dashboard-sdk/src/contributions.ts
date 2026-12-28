import { describeError } from '@oakestra/api';
import { useQueryClient } from '@tanstack/react-query';
import {
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentType,
} from 'react';
import { useNavigate } from 'react-router';

import { assertAppPath } from './app-path';
import {
  ContributionHostContext,
  HostContext,
  type ContributionEntry,
  type ContributionSnapshot,
} from './context';
import type {
  CommandContext,
  DataPointId,
  DetailAction,
  DetailActionContext,
  DetailActionPointId,
  DetailActionTarget,
  ExtensionPointId,
  IconProps,
} from './extension-points';
import { buildAddonPath } from './hooks';
import type { SlotSource } from './slot';

const NO_ENTRIES: readonly never[] = Object.freeze([]);

const EMPTY_SNAPSHOT: ContributionSnapshot = Object.freeze({
  loading: false,
  select: () => NO_ENTRIES,
});

const noSubscription = () => () => undefined;
const emptySnapshot = () => EMPTY_SNAPSHOT;

/** The current contribution snapshot, or an empty one outside a shell. */
export function useContributionSnapshot(): ContributionSnapshot {
  const host = useContext(ContributionHostContext);
  return useSyncExternalStore(
    host?.subscribe ?? noSubscription,
    host?.getSnapshot ?? emptySnapshot,
    host?.getSnapshot ?? emptySnapshot,
  );
}

/**
 * Selects the entries of any point, renderable ones included. Internal: handing out the raw
 * components of a renderable point would let a caller render them without the error boundary.
 */
export function useEntries<P extends ExtensionPointId>(
  snapshot: ContributionSnapshot,
  point: P,
  context?: object,
): readonly ContributionEntry<P>[] {
  // Not useCurrentUser(): that throws outside a shell, where this answers "nothing" instead.
  const user = useContext(HostContext)?.user ?? null;
  return useMemo(() => snapshot.select(point, user, context), [snapshot, point, user, context]);
}

/**
 * The contributions to a data point (`nav.items`, `command.actions`, the `*.detail.actions`) that
 * the current user may see, in display order. Renderable points are hosted with `<Slot>` or
 * `SlotTabs` instead, which isolate each contribution in an error boundary.
 *
 * Outside a shell (a unit test without a host) the list is empty.
 */
export function useContributions<P extends DataPointId>(point: P): readonly ContributionEntry<P>[] {
  return useEntries(useContributionSnapshot(), point);
}

/** A `DetailAction` ready for a menu: its target already bound to the page's entity. */
export interface ContributedAction {
  readonly key: string;
  readonly label: string;
  readonly icon?: ComponentType<IconProps>;
  readonly destructive: boolean;
  /** Show the entry disabled, with this text (`disabledReason` of a `RowMenuItem`). */
  readonly disabledReason?: string;
  /** Mark the entry with a `SourceTag` when `source.remote` is set, like contributed tabs. */
  readonly source: SlotSource;
  /** The absolute page a `path` action opens; absent for `run` actions. */
  readonly href?: string;
  /** Opens the page or calls `run`. A failing `run` ends up as an error notification. */
  readonly select: () => void;
}

function disabledReasonOf<C extends object>(
  item: DetailAction<C>,
  entity: Readonly<C>,
): string | undefined {
  try {
    return item.disabledReason?.(entity);
  } catch (error) {
    // The backend checks too, so a broken check leaves the action usable.
    console.error(`[extensions] disabledReason() of "${item.id}" threw`, error);
    return undefined;
  }
}

/**
 * The entries contributed to a detail page's "More actions" menu, for the page that owns `point`.
 * `target` is the entity the page shows; it reaches each `run` as part of its context.
 *
 * ```tsx
 * const actions = useContributedActions('application.detail.actions', { applicationId });
 * {actions.map((action) => (
 *   <RowMenuItem
 *     key={action.key}
 *     disabled={action.disabledReason !== undefined}
 *     disabledReason={action.disabledReason}
 *     onSelect={action.select}
 *   >
 *     {action.label}
 *   </RowMenuItem>
 * ))}
 * ```
 */
export function useContributedActions<P extends DetailActionPointId>(
  point: P,
  target: DetailActionTarget<P>,
): readonly ContributedAction[] {
  // Pages pass the target inline. It only holds ids, so its content decides whether it changed.
  const targetJson = JSON.stringify(target);
  const entity = useMemo(() => JSON.parse(targetJson) as DetailActionTarget<P>, [targetJson]);
  const entries = useEntries(useContributionSnapshot(), point, entity);
  const host = useContext(HostContext);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // react-router may return a new function on every URL change; `select` should stay the same.
  const latestNavigate = useRef(navigate);
  useLayoutEffect(() => {
    latestNavigate.current = navigate;
  });

  return useMemo(() => {
    const user = host?.user;
    if (!host || !user || entries.length === 0) return NO_ENTRIES;
    return entries.map((entry): ContributedAction => {
      const { item, source, key, addon } = entry;
      const base = {
        key,
        label: item.label,
        icon: item.icon,
        destructive: item.destructive ?? false,
        disabledReason: disabledReasonOf(item as DetailAction<object>, entity),
        source,
      };
      if (item.path !== undefined) {
        const href = item.path;
        return { ...base, href, select: () => void latestNavigate.current(href) };
      }
      const run = item.run as (ctx: DetailActionContext<object>) => void | Promise<void>;
      return {
        ...base,
        select: () => {
          const context: CommandContext = {
            api: host.api,
            notify: host.notify,
            user,
            queryClient,
            isFeatureEnabled: host.isFeatureEnabled,
            navigate: (path) => {
              assertAppPath(path);
              void latestNavigate.current(path);
            },
            ...(addon && {
              addon: {
                addonId: addon.addonId,
                basePath: addon.basePath,
                path: (...args) => buildAddonPath(addon.basePath, ...args),
              },
            }),
          };
          // The context goes last, so a page can never shadow `navigate` or `api` with an entity
          // field of the same name.
          const ctx = { ...entity, ...context };
          Promise.resolve()
            .then(() => run(ctx))
            .catch((error: unknown) => {
              console.error(`[${source.kind}:${source.id}] ${item.label} failed`, error);
              host.notify.error(`${item.label} failed`, { description: describeError(error) });
            });
        },
      };
    });
  }, [entries, entity, host, queryClient]);
}
