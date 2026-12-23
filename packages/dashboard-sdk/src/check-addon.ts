import { matchRoutes } from 'react-router';

import { relativeAddonPath } from './addon-contributions';
import { readAddonDefinition } from './addon-definition';
import { addonRouteObjects } from './addon-routes';
import type { AddonDefinition, AddonRoute } from './define-addon';

/** Every point whose items may carry a `path`. */
const LINKING_POINTS = [
  'command.actions',
  'application.detail.actions',
  'service.detail.actions',
  'cluster.detail.actions',
] as const;

/** The links the dashboard builds from a definition, each with where it was written. */
function links({ contributions = {}, settings }: AddonDefinition): [where: string, path: string][] {
  const found: [string, string][] = [];
  contributions['nav.items']?.forEach((item, index) => {
    const where = `contributions["nav.items"][${index}]`;
    found.push([`${where}.path`, item.path]);
    item.children?.forEach((child, childIndex) => {
      found.push([`${where}.children[${childIndex}].path`, child.path]);
    });
  });
  for (const point of LINKING_POINTS) {
    contributions[point]?.forEach(({ path }: { path?: string }, index) => {
      if (path !== undefined) found.push([`contributions["${point}"][${index}].path`, path]);
    });
  }
  if (settings) found.push(['settings.path', settings.path]);
  return found;
}

/**
 * Throws one error listing everything wrong with an addon definition: what makes the dashboard
 * reject the addon (a missing component, a duplicate id, an absolute path), fields it would drop
 * without failing (a `role` instead of `roles`), and nav, settings and command paths that lead to
 * none of the addon's routes. One test per addon is enough:
 *
 * ```ts
 * it('has a valid definition', () => checkAddon(addon));
 * ```
 *
 * A catch-all route (`path: '*'`) of the addon matches every path, so with one the links are not
 * checked.
 */
export function checkAddon(addon: AddonDefinition): void {
  const { definition, ignored } = readAddonDefinition(addon);
  const problems = ignored.map((path) => `${path}: unknown to this SDK, the dashboard ignores it`);

  const routes = addonRouteObjects(definition.routes ?? [], (_roles, content) => content);
  for (const [where, path] of links(definition)) {
    const pathname = `/${relativeAddonPath(path).replace(/[?#].*$/s, '')}`;
    const page = matchRoutes(routes, pathname)?.at(-1)?.route.handle as AddonRoute | undefined;
    if (!page) problems.push(`${where}: "${path}" matches none of the addon's routes`);
    else if (!page.Component) {
      problems.push(`${where}: "${path}" leads to a route without a Component, an empty page`);
    }
  }

  if (problems.length > 0) {
    throw new Error(
      `Problems in the addon definition:\n${problems.map((problem) => `- ${problem}`).join('\n')}`,
    );
  }
}
