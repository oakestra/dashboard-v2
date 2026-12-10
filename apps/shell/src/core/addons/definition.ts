import {
  EXTENSION_POINT_IDS,
  type AddonDefinition,
  type AddonRoute,
  type ExtensionPointId,
  type NavGroup,
  type WidgetSize,
} from '@oakestra/dashboard-sdk';
import { z } from 'zod';

// React components are functions, or objects tagged with $$typeof (memo, forwardRef, lazy).
export const reactComponent = z.custom<NonNullable<AddonRoute['Component']>>(
  (value) =>
    typeof value === 'function' ||
    (typeof value === 'object' && value !== null && '$$typeof' in value),
  'must be a React component',
);

const crumbComponent = z.custom<Extract<NonNullable<AddonRoute['crumb']>, object>>(
  (value) => reactComponent.safeParse(value).success,
  'must be a React component',
);

export const callable = z.custom<(...args: never[]) => unknown>(
  (value) => typeof value === 'function',
  'must be a function',
);

const contributionBase = z.object({
  id: z.string().min(1),
  order: z.number().finite().optional(),
  roles: z.array(z.string()).optional(),
});

const renderable = contributionBase.extend({
  component: reactComponent,
  visible: callable.optional(),
});

// Addon nav paths are relative to the addon base path; an absolute path would escape it.
const relativeNavPath = z
  .string()
  .refine((path) => !path.startsWith('/') && !/^[a-z]+:/i.test(path), {
    message: 'must be relative to the addon base path',
  });

const uniqueIds = (items: readonly { id: string }[], ctx: z.RefinementCtx) => {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (seen.has(item.id)) {
      ctx.addIssue({ code: 'custom', message: `duplicate id "${item.id}"`, path: [index, 'id'] });
    }
    seen.add(item.id);
  });
};

// Unknown keys are stripped rather than rejected, like everywhere else in the definition: an addon
// built against a newer SDK minor may set fields this shell does not know. The sidebar renders a
// single level, so a `children` key on a sub-item is dropped here too.
const navSubItem = contributionBase.extend({
  label: z.string().min(1),
  path: relativeNavPath,
  badge: reactComponent.optional(),
});

export const navGroupSchema = z.enum([
  'main',
  'management',
  'addons',
  'footer',
] as const satisfies readonly NavGroup[]);

const navItem = contributionBase.extend({
  label: z.string().min(1),
  path: relativeNavPath,
  icon: reactComponent.optional(),
  badge: reactComponent.optional(),
  group: navGroupSchema.optional(),
  children: z.array(navSubItem).superRefine(uniqueIds).optional(),
});

// A size this shell does not know (from a newer SDK minor) falls back to the default card instead
// of failing the addon: the hint only moves the widget around, it never makes it unrenderable.
const widgetSize = z
  .enum(['stat', 'card', 'wide'] as const satisfies readonly WidgetSize[])
  .optional()
  .catch(({ input }) => {
    console.warn('[addons] unknown widget size, rendering it as a card', input);
    return undefined;
  });

const widget = renderable.extend({ title: z.string().min(1), size: widgetSize });
const tab = renderable.extend({ label: z.string().min(1) });

// Anything that would climb out of the addon once joined to its base path. The link resolves in the
// shell's router, so an addon could otherwise point a command at any page. `%2e` is the same dot to
// the URL parser, and a backslash the same slash.
const leavesBasePath = /(^|[/\\])(\.|%2e){2}([/\\?#]|$)/i;

const commandPath = relativeNavPath.refine((path) => !leavesBasePath.test(path), {
  message: 'must not leave the addon base path',
});

// Exactly one of the two, also for JavaScript addons that the SDK's union type does not reach.
const hasOneTarget = (command: { path?: string | undefined; run?: unknown }) =>
  (command.path === undefined) !== (command.run === undefined);
const oneTarget = { message: 'must set either `path` or `run`' };

const commandAction = contributionBase
  .extend({
    label: z.string().min(1),
    description: z.string().optional(),
    keywords: z.array(z.string()).optional(),
    icon: reactComponent.optional(),
    path: commandPath.optional(),
    run: callable.optional(),
  })
  .refine(hasOneTarget, oneTarget);

const detailAction = contributionBase
  .extend({
    label: z.string().min(1),
    icon: reactComponent.optional(),
    destructive: z.boolean().optional(),
    path: commandPath.optional(),
    run: callable.optional(),
  })
  .refine(hasOneTarget, oneTarget);

const commandSource = contributionBase.extend({
  label: z.string().min(1),
  minQueryLength: z.number().int().min(1).optional(),
  search: callable,
});

const pointSchemas = {
  'nav.items': navItem,
  'home.widgets': widget,
  'application.detail.tabs': tab,
  'service.detail.tabs': tab,
  'cluster.widgets': widget,
  'command.actions': commandAction,
  'command.sources': commandSource,
  'application.detail.actions': detailAction,
  'service.detail.actions': detailAction,
  'cluster.detail.actions': detailAction,
} satisfies Record<ExtensionPointId, z.ZodType>;

const contributionsSchema = z.object(
  Object.fromEntries(
    EXTENSION_POINT_IDS.map((point) => [
      point,
      z.array(pointSchemas[point]).superRefine(uniqueIds).optional(),
    ]),
  ) as { [P in ExtensionPointId]: z.ZodOptional<z.ZodArray<(typeof pointSchemas)[P]>> },
);

const routeSchema: z.ZodType<AddonRoute> = z.lazy(() =>
  z.object({
    path: z
      .string()
      .refine((path) => !path.startsWith('/'), 'must be relative to the addon base path')
      .optional(),
    index: z.boolean().optional(),
    Component: reactComponent.optional(),
    children: z.array(routeSchema).optional(),
    roles: z.array(z.string()).optional(),
    // A label, or a component that renders one from the route params (e.g. a fetched name).
    crumb: z.union([z.string().min(1), crumbComponent]).optional(),
  }),
);

const settingsSchema = z.object({
  // The shell builds links from it, so it gets the same limits as a command's path.
  path: commandPath,
  label: z.string().min(1).optional(),
  description: z.string().optional(),
  roles: z.array(z.string()).optional(),
});

const definitionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).optional(),
  routes: z.array(routeSchema).optional(),
  contributions: contributionsSchema.optional(),
  settings: settingsSchema.optional(),
});

export class AddonDefinitionError extends Error {
  override name = 'AddonDefinitionError';
}

/**
 * Validates what an addon's `./addon` module exported. Anything that would make the shell crash
 * later (missing components, wrong id, duplicate ids) is turned into an AddonDefinitionError here,
 * so the addon ends up as a `failed` registry entry instead.
 *
 * Unknown extension points are dropped with a warning: they may come from a newer SDK minor that
 * this shell does not render yet, which is not a reason to reject the whole addon.
 */
export function parseAddonDefinition(module: unknown, expectedId: string): AddonDefinition {
  const candidate =
    typeof module === 'object' && module !== null && 'default' in module ? module.default : module;

  if (typeof candidate !== 'object' || candidate === null) {
    throw new AddonDefinitionError('./addon has no default export with an addon definition');
  }

  const contributions = (candidate as { contributions?: unknown }).contributions;
  if (typeof contributions === 'object' && contributions !== null) {
    const unknownPoints = Object.keys(contributions).filter(
      (point) => !(EXTENSION_POINT_IDS as readonly string[]).includes(point),
    );
    if (unknownPoints.length > 0) {
      console.warn(`[addons] ${expectedId}: ignoring unknown extension points`, unknownPoints);
    }
  }

  const result = definitionSchema.safeParse(candidate);
  if (!result.success) {
    throw new AddonDefinitionError(`Invalid addon definition: ${z.prettifyError(result.error)}`);
  }
  if (result.data.id !== expectedId) {
    throw new AddonDefinitionError(
      `Addon definition id "${result.data.id}" does not match the addon name "${expectedId}"`,
    );
  }
  return result.data as AddonDefinition;
}
