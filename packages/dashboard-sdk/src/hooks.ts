import { useCallback, useContext, useMemo } from 'react';

import {
  AddonContext,
  HostContext,
  type AddonContextValue,
  type HostContextValue,
  type HostLinks,
} from './context';
import { addonApiBasePath, createAddonApi, type AddonApi } from './addon-api';
import { hasAnyRole } from './permissions';
import type { CurrentUser, Notify, OakestraApi, Role } from './types';

/**
 * Host only: everything the shell provides at once, including what is not scoped to one addon.
 * Addons use the hooks below.
 */
export function useHostContext(): HostContextValue {
  const value = useContext(HostContext);
  if (!value) {
    // Most likely cause in practice: the addon bundled its own copy of the SDK instead of using the
    // shell's shared instance, so it sees a different (empty) context object.
    throw new Error(
      'useHostContext() was called outside the Oakestra dashboard shell. If this runs inside the ' +
        'shell, check that @oakestra/dashboard-sdk is shared as a singleton in the federation config.',
    );
  }
  return value;
}

export function useOakestraApi(): OakestraApi {
  return useHostContext().api;
}

/** Client for the addon's own backend, reached through the addon's UI container. See `AddonApi`. */
export function useAddonApi(): AddonApi {
  const { addonBackendFetch } = useHostContext();
  const baseUrl = addonApiBasePath(useAddonContext().addonId);
  return useMemo(() => createAddonApi(baseUrl, addonBackendFetch), [baseUrl, addonBackendFetch]);
}

export function useCurrentUser(): CurrentUser | null {
  return useHostContext().user;
}

export function useNotify(): Notify {
  return useHostContext().notify;
}

/**
 * Whether the deployment enables the feature `id`, e.g. `useFeatureEnabled('applications')`.
 * Feature ids are the ids of built-in modules and the names of addons; a deployment preset can
 * leave any of them out. Guard every link into another feature with it, so a missing feature
 * leaves no dead link. It answers from the deployment's configuration only, so addons the
 * addons-manager installs at runtime are not covered.
 */
export function useFeatureEnabled(id: string): boolean {
  return useHostContext().isFeatureEnabled(id);
}

/**
 * Links into another feature of the dashboard: a function like `useAddonPath()`'s for the pages of
 * the feature `id`, or `undefined` when the deployment leaves it out (see `useFeatureEnabled`).
 * Unlike a hard-coded `/applications/...` it still works when a deployment moves the feature.
 *
 * ```tsx
 * const applicationPath = usePlatformPath('applications');
 * return applicationPath ? <Link to={applicationPath(application._id)}>{name}</Link> : name;
 * ```
 *
 * Only the base path is certain: a package that replaces a feature under the same id may have other
 * pages below it.
 */
export function usePlatformPath(id: string): ((...args: AddonPathArgs) => string) | undefined {
  const basePath = useHostContext().featurePath(id);
  return useMemo(
    () =>
      basePath === undefined
        ? undefined
        : (...args: AddonPathArgs) => {
            // A feature mounted at the root: neither `//page` nor a relative `?search`.
            const path = buildAddonPath(basePath.replace(/\/+$/, ''), ...args);
            return path.startsWith('/') ? path : `/${path}`;
          },
    [basePath],
  );
}

/**
 * External links the deployment configures, e.g. `useHostLinks().grafanaUrl`. Every field is
 * optional: render the link only when it is set.
 */
export function useHostLinks(): HostLinks {
  return useHostContext().links;
}

export interface Permissions {
  readonly roles: readonly Role[];
  hasRole(role: Role): boolean;
  hasAnyRole(roles: readonly Role[]): boolean;
}

export function usePermissions(): Permissions {
  const user = useCurrentUser();
  return useMemo(
    () => ({
      roles: user?.roles ?? [],
      hasRole: (role: Role) => hasAnyRole(user, [role]),
      hasAnyRole: (roles: readonly Role[]) => hasAnyRole(user, roles),
    }),
    [user],
  );
}

export function useAddonContext(): AddonContextValue {
  const value = useContext(AddonContext);
  if (!value) {
    throw new Error('useAddonContext() can only be used inside UI contributed by an addon.');
  }
  return value;
}

export function useAddonBasePath(): string {
  return useAddonContext().basePath;
}

/** The optional last argument of `useAddonPath()` and `buildAddonPath()`. */
export interface AddonPathOptions {
  /**
   * The query string. Entries whose value is `undefined` or `null` are left out, so optional
   * filters need no condition at the call site. A string is used as it is (a leading `?` is
   * optional).
   */
  search?:
    | string
    | URLSearchParams
    | Readonly<Record<string, string | number | boolean | null | undefined>>;
  /** The fragment, with or without its `#`. Used as it is, not encoded. */
  hash?: string;
}

/** Path segments, optionally followed by `AddonPathOptions`. */
export type AddonPathArgs =
  | readonly (string | number)[]
  | readonly [...segments: (string | number)[], options: AddonPathOptions];

function searchString(search: AddonPathOptions['search']): string {
  if (search === undefined) return '';
  if (typeof search === 'string') return search.replace(/^\?/, '');
  if (search instanceof URLSearchParams) return search.toString();
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined && value !== null) params.append(key, String(value));
  }
  return params.toString();
}

/**
 * `useAddonPath()` for code that cannot call hooks, such as a command's `run`, where
 * `ctx.addon.path` is usually what you want. Both are this function.
 */
export function buildAddonPath(basePath: string, ...args: AddonPathArgs): string {
  const last = args.at(-1);
  const options = typeof last === 'object' ? last : undefined;
  const segments = (options ? args.slice(0, -1) : args) as readonly (string | number)[];
  const path = [
    basePath,
    ...segments
      .map(String)
      .filter((segment) => segment !== '')
      .map(encodeURIComponent),
  ].join('/');
  if (!options) return path;
  const search = searchString(options.search);
  const hash = options.hash?.replace(/^#/, '');
  return `${path}${search ? `?${search}` : ''}${hash ? `#${hash}` : ''}`;
}

/**
 * Returns a function that builds absolute paths below the addon's base path:
 * `addonPath('details', id)` is `/addons/<id>/details/<encoded id>`, `addonPath()` the base path.
 *
 * Every argument is one path segment and gets URI-encoded, so ids containing `/`, `?` or spaces
 * stay a single segment and `useParams()` returns them unchanged. Pass `'a', 'b'`, not `'a/b'`.
 * Empty segments are skipped.
 *
 * A query string or fragment goes in an options object at the end, never into a segment:
 * `addonPath('details', id, { search: { tab: 'logs' }, hash: 'events' })` is
 * `/addons/<id>/details/<encoded id>?tab=logs#events`.
 */
export function useAddonPath(): (...args: AddonPathArgs) => string {
  const basePath = useAddonBasePath();
  return useCallback((...args: AddonPathArgs) => buildAddonPath(basePath, ...args), [basePath]);
}

/**
 * Prefixes query keys with the addon id so addons cannot collide with each other or with the
 * shell in the shared QueryClient.
 */
export function addonQueryKey<const T extends readonly unknown[]>(
  addonId: string,
  ...parts: T
): readonly ['addon', string, ...T] {
  return ['addon', addonId, ...parts];
}

/**
 * `addonQueryKey` bound to the addon the component belongs to: `addonKey('jobs', id)`. The function
 * keeps its identity between renders.
 */
export function useAddonQueryKey(): <const T extends readonly unknown[]>(
  ...parts: T
) => readonly ['addon', string, ...T] {
  const { addonId } = useAddonContext();
  return useCallback((...parts) => addonQueryKey(addonId, ...parts), [addonId]);
}
