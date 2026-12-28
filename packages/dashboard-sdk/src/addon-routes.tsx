/**
 * The routes of an addon as react-router objects and the breadcrumbs they produce, for the shell
 * and the test host. Only the "Access denied" page and the source of the user differ between the
 * two, so the gate is passed in.
 */
import type { ReactNode } from 'react';
import { matchRoutes, Outlet, type RouteMatch, type RouteObject } from 'react-router';

import type { AddonRoute } from './define-addon';
import { hasAnyRole } from './permissions';
import type { CurrentUser, Role } from './types';

/** Wraps what a route with `roles` renders. */
export type AddonRoleGate = (roles: readonly Role[], content: ReactNode) => ReactNode;

/** The addon's own route is each object's `handle`, for the crumbs and for checks. */
export function addonRouteObjects(
  routes: readonly AddonRoute[],
  gate: AddonRoleGate,
): RouteObject[] {
  return routes.map((route) => toRouteObject(route, gate));
}

function toRouteObject(route: AddonRoute, gate: AddonRoleGate): RouteObject {
  // A route without a component renders its children, like in react-router. The gate wraps that
  // outlet too, which is how a parent's roles also guard every child route.
  const content = route.Component ? <route.Component /> : <Outlet />;
  const element = route.roles && route.roles.length > 0 ? gate(route.roles, content) : content;
  if (route.index) return { index: true, element, handle: route };
  return {
    ...(route.path !== undefined ? { path: route.path } : {}),
    element,
    handle: route,
    ...(route.children ? { children: addonRouteObjects(route.children, gate) } : {}),
  };
}

/**
 * The addon routes that `pathname` matches, outermost first. Empty for paths outside `base` (the
 * addon's base path) or matching none of its routes.
 */
export function matchAddonRoutes(
  routes: RouteObject[],
  base: string,
  pathname: string,
): RouteMatch[] {
  // react-router matches paths case-insensitively, so `/Addons/example/about` renders the page too.
  if (!pathname.toLowerCase().startsWith(base.toLowerCase())) return [];
  return matchRoutes(routes, pathname.slice(base.length) || '/') ?? [];
}

/** One breadcrumb of an addon route, before a host renders its label. */
export interface AddonCrumb {
  /** Position of its route among the matches. Unique within a trail. */
  readonly index: number;
  readonly crumb: NonNullable<AddonRoute['crumb']>;
  readonly params: Readonly<Record<string, string | undefined>>;
  readonly to: string;
  /** Decoded last path segment, shown while a component crumb suspends and after it failed. */
  readonly fallback: string;
}

/**
 * The crumbs of the matched routes that declare one. On a denied route the host renders "Access
 * denied" and a text crumb stays, but a crumb component may fetch data the user is not allowed to
 * read, so none runs from there on. A parent's roles guard its children, so the first denial ends
 * the trail.
 */
export function addonCrumbTrail(
  matches: readonly RouteMatch[],
  base: string,
  user: CurrentUser | null,
): AddonCrumb[] {
  const trail: AddonCrumb[] = [];
  for (const [index, { route, params, pathname }] of matches.entries()) {
    const { crumb, roles } = route.handle as AddonRoute;
    const denied = !hasAnyRole(user, roles);
    if (denied && typeof crumb !== 'string') break;
    if (crumb) {
      const to = pathname === '/' ? base : `${base}${pathname}`;
      trail.push({ index, crumb, params, to, fallback: lastSegment(pathname) });
    }
    if (denied) break;
  }
  return trail;
}

function lastSegment(pathname: string): string {
  const segment = pathname.split('/').filter(Boolean).at(-1) ?? '';
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
