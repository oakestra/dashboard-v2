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

import {
  ContributionHostContext,
  HostContext,
  type ContributionEntry,
  type ContributionSnapshot,
} from './context';
import type {
  CommandContext,
  DataPointId,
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
  /** Mark the entry with a `SourceTag` when `source.remote` is set, like contributed tabs. */
  readonly source: SlotSource;
  /** The absolute page a `path` action opens; absent for `run` actions. */
  readonly href?: string;
  /** Opens the page or calls `run`. A failing `run` ends up as an error notification. */
  readonly select: () => void;
}

const ORIGIN = 'http://dashboard.invalid';

// Parsed rather than checked for a leading slash: `//host` and `/\host` are other origins.
function isAppPath(path: string): boolean {
  if (!path.startsWith('/')) return false;
  try {
    return new URL(path, ORIGIN).origin === ORIGIN;
  } catch {
    return false;
  }
}

/**
 * The entries contributed to a detail page's "More actions" menu, for the page that owns `point`.
 * `target` is the entity the page shows; it reaches each `run` as part of its context.
 *
 * ```tsx
 * const actions = useContributedActions('application.detail.actions', { applicationId });
 * {actions.map((action) => (
 *   <DropdownMenuItem key={action.key} onSelect={action.select}>{action.label}</DropdownMenuItem>
 * ))}
 * ```
 */
export function useContributedActions<P extends DetailActionPointId>(
  point: P,
  target: DetailActionTarget<P>,
): readonly ContributedAction[] {
  const entries = useContributions(point);
  const host = useContext(HostContext);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // `select` runs later than the render that built it; it must see the entity of the moment.
  const latest = useRef({ target, navigate });
  useLayoutEffect(() => {
    latest.current = { target, navigate };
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
        source,
      };
      if (item.path !== undefined) {
        const href = item.path;
        return { ...base, href, select: () => void latest.current.navigate(href) };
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
              if (!isAppPath(path)) {
                throw new Error(`navigate() needs an absolute path, got "${path}"`);
              }
              void latest.current.navigate(path);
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
          const ctx = { ...latest.current.target, ...context };
          Promise.resolve()
            .then(() => run(ctx))
            .catch((error: unknown) => {
              console.error(`[${source.kind}:${source.id}] ${item.label} failed`, error);
              host.notify.error(`${item.label} failed`, { description: describeError(error) });
            });
        },
      };
    });
  }, [entries, host, queryClient]);
}
