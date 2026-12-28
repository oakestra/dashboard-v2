/**
 * How a host turns the contributions of addons into what a page renders: paths resolved, items the
 * user may not see dropped, the rest in display order. The shell's registry and the test host both
 * go through here, so an addon's tests see what the dashboard would show.
 */
import { isContributionVisible } from './contribution-visibility';
import type { AddonDefinition } from './define-addon';
import type {
  CommandAction,
  Contributions,
  DetailActionPointId,
  ExtensionPointId,
  ExtensionPoints,
  NavItem,
} from './extension-points';
import type { SlotSource } from './slot';
import type { CurrentUser } from './types';

/** Strips a leading `./` or `/` from an addon nav path. The addon's root comes out empty. */
export function relativeAddonPath(path: string): string {
  return path.replace(/^\.?\/?/, '');
}

/** Joins a path an addon wrote relative to itself, which may carry a query or a hash. */
export function joinAddonPath(basePath: string, relative: string): string {
  const trimmed = relativeAddonPath(relative);
  if (!trimmed) return basePath;
  // A query on the addon's index route: `/applications?new=1`, not `/applications/?new=1`.
  return /^[?#]/.test(trimmed) ? `${basePath}${trimmed}` : `${basePath}/${trimmed}`;
}

const DETAIL_ACTION_POINTS = [
  'application.detail.actions',
  'service.detail.actions',
  'cluster.detail.actions',
] as const satisfies readonly DetailActionPointId[];

/**
 * Addon nav, command and detail action paths are written relative to the addon; the registry
 * stores absolute ones.
 */
export function resolveAddonContributions(
  definition: AddonDefinition,
  basePath: string,
): Contributions {
  const contributions = definition.contributions ?? {};
  const navItems = contributions['nav.items'];
  const actions = contributions['command.actions'];
  const resolveAction = <A extends { path?: string }>(action: A): A =>
    action.path === undefined ? action : { ...action, path: joinAddonPath(basePath, action.path) };
  const detailActions: Contributions = {};
  for (const point of DETAIL_ACTION_POINTS) {
    const items = contributions[point] as readonly ExtensionPoints[typeof point][] | undefined;
    if (items) Object.assign(detailActions, { [point]: items.map(resolveAction) });
  }
  return {
    ...contributions,
    ...(navItems && {
      'nav.items': navItems.map((item): NavItem => ({
        ...item,
        group: item.group ?? 'addons',
        path: joinAddonPath(basePath, item.path),
        children: item.children?.map((child) => ({
          ...child,
          path: joinAddonPath(basePath, child.path),
        })),
      })),
    }),
    ...(actions && {
      'command.actions': actions.map((action): CommandAction => resolveAction(action)),
    }),
    ...detailActions,
  };
}

/** What one source (a core module or an addon) contributes, as `selectContributions` reads it. */
export interface RegisteredContributions<S extends SlotSource = SlotSource> {
  source: S;
  contributions: Contributions;
  /** Registration order, used as the last sort key so equal `order`s stay stable. */
  sequence: number;
}

export interface ResolvedContribution<
  P extends ExtensionPointId,
  S extends SlotSource = SlotSource,
> {
  item: ExtensionPoints[P];
  source: S;
}

/** What a contribution is called in an error message: its title or label. */
export function contributionLabel(item: object): string {
  for (const key of ['title', 'label'] as const) {
    if (key in item) {
      const value = (item as Record<typeof key, unknown>)[key];
      if (typeof value === 'string') return value;
    }
  }
  return 'Contribution';
}

const UNORDERED = Number.MAX_SAFE_INTEGER;

/** Items without an `order` go last. `sort` is stable, so ties keep their position. */
export function compareOrder(a: number | undefined, b: number | undefined): number {
  return (a ?? UNORDERED) - (b ?? UNORDERED);
}

/**
 * Flattens all contributions to `point`, drops the ones the user may not see and sorts the rest.
 *
 * `context` is what the page hosting `point` is about; it feeds each contribution's `visible()`.
 */
export function selectContributions<P extends ExtensionPointId, S extends SlotSource>(
  sources: Readonly<Record<string, RegisteredContributions<S>>>,
  point: P,
  user: CurrentUser | null,
  context?: object,
): ResolvedContribution<P, S>[] {
  const result: (ResolvedContribution<P, S> & { sequence: number })[] = [];
  for (const { source, contributions, sequence } of Object.values(sources)) {
    for (const item of contributions[point] ?? []) {
      if (!isContributionVisible(point, item, user, context)) continue;
      result.push({ item, source, sequence });
    }
  }
  result.sort(
    (a, b) =>
      compareOrder(a.item.order, b.item.order) ||
      compareRemote(a.source, b.source) ||
      a.sequence - b.sequence,
  );
  return result.map(({ item, source }) => ({ item, source }));
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/**
 * Remote addons register whenever their module finishes downloading, so their sequence would
 * reshuffle ties on every reload. They go after everything built into the shell, sorted by display
 * name and then id. Two items from one source compare equal and keep their declared order.
 */
function compareRemote(a: SlotSource, b: SlotSource): number {
  const aName = remoteName(a);
  const bName = remoteName(b);
  if (aName === undefined || bName === undefined) {
    if (aName === bName) return 0;
    return aName === undefined ? -1 : 1;
  }
  if (a.id === b.id) return 0;
  return collator.compare(aName, bName) || (a.id < b.id ? -1 : 1);
}

function remoteName(source: SlotSource): string | undefined {
  if (source.kind !== 'addon' || !source.remote) return undefined;
  return source.displayName ?? source.id;
}
