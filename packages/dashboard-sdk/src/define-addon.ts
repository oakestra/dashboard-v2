import type { ComponentType } from 'react';

import type { Contributions } from './extension-points';
import type { Role } from './types';

/** Props of a component `crumb`. */
export interface AddonCrumbProps {
  /** Params of the matched addon route, e.g. `{ clusterId: '...' }` for `clusters/:clusterId`. */
  readonly params: Readonly<Record<string, string | undefined>>;
}

/**
 * A page of an addon, mounted below `/addons/<name>/`.
 *
 * Route data loading is not supported here because addon routes are attached after the router is
 * created. Use TanStack Query inside the component instead.
 */
export interface AddonRoute {
  /** Relative to the addon base path. Omit it together with `index: true` for the index route. */
  path?: string;
  index?: boolean;
  Component?: ComponentType;
  children?: readonly AddonRoute[];
  /**
   * Roles allowed to open this route and everything below it. Missing or empty means everyone.
   * Others get the shell's "Access denied" page, the same one core pages show. `roles` on a nav
   * item only hides the link; this is what keeps a typed URL out.
   */
  roles?: readonly Role[];
  /**
   * Breadcrumb for this route, shown after the addon's own crumb and linking to the matched path.
   * Routes without one add no crumb. A component renders a label that depends on the URL, e.g. a
   * cluster name fetched with `useQuery`: it gets the route params and renders in the header,
   * outside the page, so it must not rely on anything the page provides. While it suspends or
   * after it throws, the shell shows the last matched path segment instead.
   */
  crumb?: string | ComponentType<AddonCrumbProps>;
}

/**
 * Where the addon keeps its settings. The page itself is one of the addon's `routes`, built with
 * `SettingsForm` from `@oakestra/ui/form`; declaring it here lets the shell link to it from the
 * addon manager and the command palette, so people find it without knowing the addon's own
 * navigation. The shell's Settings page does not list it.
 */
export interface AddonSettings {
  /** Path of the settings route, relative to the addon base path, e.g. `settings`. */
  path: string;
  /** Name of the entry in lists. Defaults to the addon's `label`. */
  label?: string;
  /** One sentence on what can be set there. */
  description?: string;
  /**
   * Who gets the links. Missing or empty means everyone. This only hides links: put the same
   * `roles` on the route, which is what keeps a typed URL out.
   */
  roles?: readonly Role[];
}

/**
 * What an addon adds to the dashboard. It has no id: the name an addon runs under is decided when
 * it is installed, so one build works under several. Components read it from
 * `useAddonContext()`.
 */
export interface AddonDefinition {
  /**
   * Human-readable name of the addon's UI, e.g. for its breadcrumb and in the addon manager.
   * Defaults to the name the addon is installed under.
   */
  label?: string;
  routes?: readonly AddonRoute[];
  contributions?: Contributions;
  /** Shells that predate this field ignore it; the addon's own nav item still leads there. */
  settings?: AddonSettings;
}

/**
 * Declares an addon. The returned object is what `./addon` must export as its default export.
 *
 * This is an identity function; it exists so addon authors get type checking and completion
 * without having to spell out the type. Not generic, because TypeScript only reports unknown keys
 * of a literal against a concrete type, and a `role` instead of `roles` opens a page to all.
 */
export function defineAddon(definition: AddonDefinition): AddonDefinition {
  return definition;
}
