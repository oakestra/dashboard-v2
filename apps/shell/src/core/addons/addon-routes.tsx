import { hasAnyRole, type AddonRoute, type CurrentUser } from '@oakestra/dashboard-sdk';
import { addonRouteObjects as createRouteObjects } from '@oakestra/dashboard-sdk/host';
import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { RouteObject } from 'react-router';

import { AuthSessionContext } from '../auth/auth-context';

/** The page shown for a route the user lacks the roles for. Provided by the app. */
export const AddonForbiddenContext = createContext<ReactNode>(null);

// Definitions are immutable once validated, so the route tree is built once per definition and
// shared by the host (rendering) and the breadcrumbs (matching), which therefore always agree.
const cache = new WeakMap<readonly AddonRoute[], RouteObject[]>();

export function addonRouteObjects(routes: readonly AddonRoute[]): RouteObject[] {
  let objects = cache.get(routes);
  if (!objects) {
    objects = createRouteObjects(routes, (roles, content) => (
      <RoleGate roles={roles}>{content}</RoleGate>
    ));
    cache.set(routes, objects);
  }
  return objects;
}

function RoleGate({ roles, children }: { roles: readonly string[]; children: ReactNode }) {
  const forbidden = useContext(AddonForbiddenContext);
  return hasAnyRole(useSessionUser(), roles) ? children : forbidden;
}

const noSubscription = () => () => {};

/**
 * Reads the user straight from the session store, so the host also renders without an auth
 * provider (and without the SDK's HostContext, which only addon UI needs).
 */
export function useSessionUser(): CurrentUser | null {
  const session = useContext(AuthSessionContext);
  return useSyncExternalStore(
    session ? session.store.subscribe : noSubscription,
    () => session?.store.getState().user ?? null,
  );
}
