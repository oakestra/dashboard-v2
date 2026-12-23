import { z } from 'zod';

import type { AddonDefinition, AddonRoute } from './define-addon';
import {
  EXTENSION_POINT_IDS,
  type ExtensionPointId,
  type NavGroup,
  type WidgetSize,
} from './extension-points';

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

// Anything that would climb out of the addon once joined to its base path. The link resolves in the
// shell's router, so an addon could otherwise point a command at any page. `%2e` is the same dot to
// the URL parser, and a backslash the same slash.
const leavesBasePath = /(^|[/\\])(\.|%2e){2}([/\\?#]|$)/i;

// Every path the shell joins to the addon's base path to build a link.
const addonPath = z
  .string()
  .refine((path) => !path.startsWith('/') && !/^[a-z]+:/i.test(path), {
    message: 'must be relative to the addon base path',
  })
  .refine((path) => !leavesBasePath.test(path), { message: 'must not leave the addon base path' });

const uniqueIds = (items: readonly { id: string }[], ctx: z.RefinementCtx) => {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (seen.has(item.id)) {
      ctx.addIssue({ code: 'custom', message: `duplicate id "${item.id}"`, path: [index, 'id'] });
    }
    seen.add(item.id);
  });
};

// Unknown keys are stripped (and reported, see ignoredFields) rather than rejected, like everywhere
// else in the definition: an addon built against a newer SDK minor may set fields this shell does
// not know. The sidebar renders a single level, so a `children` key on a sub-item is dropped too.
const navSubItem = contributionBase.extend({
  label: z.string().min(1),
  path: addonPath,
  badge: reactComponent.optional(),
  visible: callable.optional(),
});

export const navGroupSchema = z.enum([
  'main',
  'management',
  'addons',
  'footer',
] as const satisfies readonly NavGroup[]);

// A group this shell does not know (from a newer SDK minor) falls back to the default one, for the
// same reason as an unknown widget size. Presets are written for this shell and stay strict.
const navGroup = navGroupSchema.optional().catch(undefined);

const navItem = contributionBase.extend({
  label: z.string().min(1),
  path: addonPath,
  icon: reactComponent.optional(),
  badge: reactComponent.optional(),
  visible: callable.optional(),
  group: navGroup,
  children: z.array(navSubItem).superRefine(uniqueIds).optional(),
});

// A size this shell does not know (from a newer SDK minor) falls back to the default card instead
// of failing the addon, since the hint only affects the layout.
const widgetSize = z
  .enum(['stat', 'card', 'wide'] as const satisfies readonly WidgetSize[])
  .optional()
  .catch(undefined);

const widget = renderable.extend({ title: z.string().min(1), size: widgetSize });
const tab = renderable.extend({ label: z.string().min(1) });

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
    path: addonPath.optional(),
    run: callable.optional(),
  })
  .refine(hasOneTarget, oneTarget);

const detailAction = contributionBase
  .extend({
    label: z.string().min(1),
    icon: reactComponent.optional(),
    destructive: z.boolean().optional(),
    visible: callable.optional(),
    disabledReason: callable.optional(),
    path: addonPath.optional(),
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
  path: addonPath,
  label: z.string().min(1).optional(),
  description: z.string().optional(),
  roles: z.array(z.string()).optional(),
});

const definitionSchema = z.object({
  label: z.string().min(1).optional(),
  routes: z.array(routeSchema).optional(),
  contributions: contributionsSchema.optional(),
  settings: settingsSchema.optional(),
});

export class AddonDefinitionError extends Error {
  override name = 'AddonDefinitionError';
}

export interface AddonDefinitionReading {
  readonly definition: AddonDefinition;
  /**
   * Paths of what validation dropped, e.g. `routes[2].role`: unknown fields and extension points,
   * and values of a layout hint (nav group, widget size) this SDK does not know.
   */
  readonly ignored: readonly string[];
}

/**
 * Validates what an addon's `./addon` module exported. Anything that would make the shell crash
 * later (missing components, duplicate ids) is turned into an AddonDefinitionError here, so the
 * addon ends up as a `failed` registry entry instead.
 */
export function readAddonDefinition(module: unknown): AddonDefinitionReading {
  const candidate =
    typeof module === 'object' && module !== null && 'default' in module ? module.default : module;

  if (typeof candidate !== 'object' || candidate === null) {
    throw new AddonDefinitionError('./addon has no default export with an addon definition');
  }

  const result = definitionSchema.safeParse(candidate);
  if (!result.success) {
    throw new AddonDefinitionError(`Invalid addon definition: ${z.prettifyError(result.error)}`);
  }
  return {
    definition: result.data as AddonDefinition,
    ignored: ignoredFields(candidate, result.data),
  };
}

/**
 * `readAddonDefinition` for a host. What was dropped only gets a warning: it may come from a newer
 * SDK minor, or be a misspelled `roles` on a route.
 */
export function parseAddonDefinition(module: unknown, addonName: string): AddonDefinition {
  const { definition, ignored } = readAddonDefinition(module);
  if (ignored.length > 0) {
    console.warn(`[addons] ${addonName}: ignoring unknown fields or values`, ignored);
  }
  return definition;
}

/**
 * Paths in `input` that are missing or changed in `parsed`. Components and functions pass validation
 * by reference and are not looked into.
 */
function ignoredFields(input: unknown, parsed: unknown, path: PropertyKey[] = []): string[] {
  if (input === parsed) return [];
  if (!isObject(input) || !isObject(parsed)) return [z.core.toDotPath(path)];
  return Object.entries(input).flatMap(([key, value]) => {
    const at = [...path, Array.isArray(input) ? Number(key) : key];
    return Object.hasOwn(parsed, key)
      ? ignoredFields(value, parsed[key], at)
      : [z.core.toDotPath(at)];
  });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
