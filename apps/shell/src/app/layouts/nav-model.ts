import type { CurrentUser, NavGroup, NavItem, NavSubItem } from '@oakestra/dashboard-sdk';
import { compareOrder, isContributionVisible } from '@oakestra/dashboard-sdk/host';

import { addonLabel, type AddonEntry } from '../../core/addons/addon-registry';
import type { Preset } from '../../core/config/preset';
import {
  navItemKey,
  sourceKey,
  type ContributionSource,
  type ResolvedContribution,
} from '../../core/extensions/registry';

export interface NavSubEntry {
  key: string;
  item: NavSubItem;
}

export interface NavEntry {
  key: string;
  item: NavItem;
  source: ContributionSource;
  /** Sub-items the user may see, sorted. Empty when the item has none or all are hidden. */
  children: NavSubEntry[];
}

/**
 * Attaches the visible, sorted sub-items to each nav item. Top-level items were already filtered
 * and sorted by the registry; sub-items follow the same rules (`roles` and `visible`, then `order`, then
 * declaration order).
 */
export function buildNavEntries(
  items: readonly ResolvedContribution<'nav.items'>[],
  user: CurrentUser | null,
): NavEntry[] {
  return items.map(({ item, source }) => {
    const key = navItemKey(source, item.id);
    const children = (item.children ?? [])
      .filter((child) => isContributionVisible('nav.items', child, user))
      .sort((a, b) => compareOrder(a.order, b.order))
      .map((child) => ({ key: `${key}/${child.id}`, item: child }));
    return { key, item, source, children };
  });
}

type NavOverrides = Preset['nav']['items'];

/** Sidebar groups in sidebar order. */
export const NAV_GROUPS = [
  'main',
  'management',
  'addons',
  'footer',
] as const satisfies readonly NavGroup[];

/** An addon that is still downloading, held in its alphabetical place in the Addons group. */
export interface LoadingNavRow {
  key: string;
  loading: true;
  addonId: string;
  /** What the addon is called until its definition (and label) arrives: its name. */
  label: string;
}

export type NavRow = NavEntry | LoadingNavRow;

export function isLoadingRow(row: NavRow): row is LoadingNavRow {
  return 'loading' in row;
}

const isRemote = (source: ContributionSource) => source.kind === 'addon' && source.remote === true;

/**
 * Places the top-level entries in their groups and orders each group, in sidebar order.
 *
 * - The preset's `nav.items` replace label, order and group, and drop hidden entries. The key stays
 *   the original one, because it is what the preset (and the active-link logic) refers to.
 *   Sub-items follow their parent.
 * - Remote addons always land in `addons`, whatever `group` they ask for: they arrive whenever their
 *   download finishes and must not push themselves between the built-in items. Only a preset
 *   `group` moves one elsewhere. Core modules and linked packages keep the group they choose.
 * - `addons` is ordered by `orderAddonsGroup`, every other group by `order`, then the registry's
 *   position.
 */
export function arrangeNav(entries: readonly NavEntry[], overrides: NavOverrides): NavEntry[] {
  const placed = entries.flatMap((entry) => {
    const override = overrides[entry.key];
    if (override?.hidden) return [];
    const group = override?.group ?? (isRemote(entry.source) ? 'addons' : undefined);
    if (!override && group === undefined) return [entry];
    const item: NavItem = {
      ...entry.item,
      ...(override?.label !== undefined ? { label: override.label } : {}),
      ...(override?.order !== undefined ? { order: override.order } : {}),
      ...(group !== undefined ? { group } : {}),
    };
    return [{ ...entry, item }];
  });
  return NAV_GROUPS.flatMap((group) => {
    const members = placed.filter((entry) => navGroupOf(entry) === group);
    return group === 'addons'
      ? orderAddonsGroup(members, overrides)
      : members.sort((a, b) => compareOrder(a.item.order, b.item.order));
  });
}

export function navGroupOf(entry: NavEntry): NavGroup {
  return entry.item.group ?? 'main';
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/**
 * The Addons group holds up to a few dozen items from as many sources, each choosing an `order`
 * without knowing the others, so their `order`s mean nothing against each other. The group is one
 * A to Z list instead, built-in or remote alike:
 *
 * 1. Items with a preset `order` come first, by that order: the deployment's way to pin one.
 * 2. The rest in blocks, one per source, so the items of one addon stay together. Blocks are sorted
 *    by the label of their first item (case-insensitive, digits by value), then by source key;
 *    within a block, items keep their `order` and then their declaration order.
 *
 * A loading row stands for the block its addon will get, sorted by the addon's name. Sorting is
 * idempotent, so the sidebar can sort again with the loading rows mixed in.
 */
export function orderAddonsGroup<R extends NavRow>(
  rows: readonly R[],
  overrides: NavOverrides,
): R[] {
  const pinned: { row: R; order: number; index: number }[] = [];
  const rest: { row: R; index: number }[] = [];
  rows.forEach((row, index) => {
    const order = isLoadingRow(row) ? undefined : overrides[row.key]?.order;
    if (order === undefined) rest.push({ row, index });
    else pinned.push({ row, order, index });
  });
  pinned.sort((a, b) => a.order - b.order || a.index - b.index);

  const withinBlock = (a: { row: R; index: number }, b: { row: R; index: number }) =>
    compareOrder(itemOrder(a.row), itemOrder(b.row)) || a.index - b.index;
  const blockLabels = new Map<string, string>();
  for (const { row } of [...rest].sort(withinBlock)) {
    const block = blockOf(row);
    if (!blockLabels.has(block)) blockLabels.set(block, rowLabel(row));
  }
  rest.sort((a, b) => {
    const aBlock = blockOf(a.row);
    const bBlock = blockOf(b.row);
    if (aBlock === bBlock) return withinBlock(a, b);
    return (
      collator.compare(blockLabels.get(aBlock) ?? '', blockLabels.get(bBlock) ?? '') ||
      (aBlock < bBlock ? -1 : 1)
    );
  });
  return [...pinned, ...rest].map(({ row }) => row);
}

function blockOf(row: NavRow): string {
  return sourceKey(isLoadingRow(row) ? { kind: 'addon', id: row.addonId } : row.source);
}

function rowLabel(row: NavRow): string {
  return isLoadingRow(row) ? row.label : row.item.label;
}

function itemOrder(row: NavRow): number | undefined {
  return isLoadingRow(row) ? undefined : row.item.order;
}

/**
 * One loading row per remote addon that is still downloading and has no nav entries yet. Failed
 * and incompatible addons get none, `AddonIssuesNotice` reports those. An addon the preset hides
 * or moves out of the Addons group gets none either, so its row does not flash where its item will
 * never be.
 */
export function loadingAddonRows(
  addons: readonly AddonEntry[],
  entries: readonly NavEntry[],
  overrides: NavOverrides,
): LoadingNavRow[] {
  const present = new Set(entries.map((entry) => sourceKey(entry.source)));
  const overridden = Object.entries(overrides);
  return addons.flatMap((addon) => {
    if (addon.state !== 'loading' || addon.origin === 'linked') return [];
    const block = sourceKey({ kind: 'addon', id: addon.name });
    if (present.has(block)) return [];
    const prefix = `${block}:`;
    const elsewhere = overridden.some(
      ([key, override]) =>
        key.startsWith(prefix) &&
        (override.hidden === true || (override.group !== undefined && override.group !== 'addons')),
    );
    if (elsewhere) return [];
    return [
      {
        key: `loading:${addon.name}`,
        loading: true,
        addonId: addon.name,
        label: addonLabel(addon),
      },
    ];
  });
}

/**
 * The key of the one entry that should be highlighted for `pathname`: the one with the longest
 * matching path. Prefix matching alone would also light up `/addons/x` on `/addons/x/jobs`, so a
 * parent and its sub-item (or two flat items of one addon) would both look selected. On a tie, a
 * sub-item wins over its parent, which covers an "Overview" sub-item pointing at the parent's path.
 */
export function findActiveKey(entries: readonly NavEntry[], pathname: string): string | undefined {
  let best: { key: string; length: number; depth: number } | undefined;
  const consider = (key: string, path: string, depth: number) => {
    if (!matchesPath(path, pathname)) return;
    if (!best || path.length > best.length || (path.length === best.length && depth > best.depth)) {
      best = { key, length: path.length, depth };
    }
  };
  for (const entry of entries) {
    consider(entry.key, entry.item.path, 0);
    for (const child of entry.children) consider(child.key, child.item.path, 1);
  }
  return best?.key;
}

function matchesPath(path: string, pathname: string): boolean {
  if (path === '/') return pathname === '/';
  return pathname === path || pathname.startsWith(`${path}/`);
}
