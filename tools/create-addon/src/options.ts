import { parseArgs } from 'node:util';

/** What the addons already in the workspace use, so a new one cannot collide with them. */
export interface WorkspaceState {
  addonNames: readonly string[];
  prefixes: readonly string[];
  /** Dev ports of the addons, set in vite.config.ts or derived from their names. */
  ports: readonly number[];
}

export const TEMPLATES = ['full', 'minimal'] as const;
export type TemplateName = (typeof TEMPLATES)[number];

export interface AddonOptions {
  name: string;
  prefix: string;
  label: string;
  template: TemplateName;
  port: number;
  /**
   * Whether vite.config.ts names the port. Only when `--port` was given or the port derived from
   * the name is taken; otherwise oakestraAddon() derives the same one itself.
   */
  explicitPort: boolean;
  /** Absolute target directory of a standalone addon, `undefined` for `addons/<name>`. */
  dir: string | undefined;
  install: boolean;
}

export class UsageError extends Error {}

export const USAGE = `Usage: pnpm create:addon <name> [--template full|minimal] [--prefix <letters>]
                          [--label <text>] [--port <n>] [--dir <path>] [--no-install]

  name        addon name, lowercase letters, digits and "-" (the name in /ui-addons)
  --template  full (default): a list and a detail page, a settings page saved to the addon's
              backend, a home widget and tests against a fake backend
              minimal: one page and its tests
  --prefix    Tailwind class prefix, letters a-z only (default: the letters of the name)
  --label     display name in the sidebar and breadcrumbs (default: the name in title case)
  --port      dev server port (default: derived from the name, 5200 to 5999, as
              oakestraAddon() does; the next free one if another addon has it)
  --dir       create a standalone addon in this directory, outside the repository, with
              @oakestra/* dependencies from npm instead of the workspace
  --no-install  do not run pnpm install after creating a workspace addon`;

// The same rules as oakestraAddon() in @oakestra/dashboard-sdk/vite, which fails the build on a
// mismatch. Checking here means the error shows up before anything is written.
const NAME = /^[a-z0-9-]+$/;
const PREFIX = /^[a-z]+$/;
// The label ends up unescaped in TSX text, string literals, HTML and JSON.
const UNSAFE_LABEL = /[<>{}"'`$\\&\p{Cc}]/u;

/** Port of the shell's own dev server; addon ports start above it. */
export const SHELL_PORT = 5173;

export function titleCase(name: string): string {
  return name
    .split('-')
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(' ');
}

export function defaultPrefix(name: string): string {
  return name.replace(/[^a-z]/g, '');
}

const DERIVED_PORT_FIRST = 5200;
const DERIVED_PORT_COUNT = 800;

/**
 * A copy of `defaultAddonPort` in `@oakestra/dashboard-sdk/vite`: tools may not import the SDK, and
 * this one runs before the addon has any dependencies. Both tests pin the same values, so the
 * two cannot drift apart unnoticed.
 */
export function defaultAddonPort(name: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < name.length; index++) {
    hash = Math.imul(hash ^ name.charCodeAt(index), 0x01000193) >>> 0;
  }
  return DERIVED_PORT_FIRST + (hash % DERIVED_PORT_COUNT);
}

/** The derived port of `name`, or the next one in the range that no other addon uses. */
export function freePort(name: string, used: readonly number[]): number {
  let port = defaultAddonPort(name);
  for (let tries = 0; used.includes(port) && tries < DERIVED_PORT_COUNT; tries++) {
    port = port + 1 >= DERIVED_PORT_FIRST + DERIVED_PORT_COUNT ? DERIVED_PORT_FIRST : port + 1;
  }
  return port;
}

export interface RawArgs {
  name: string | undefined;
  template?: string;
  prefix?: string;
  label?: string;
  port?: string;
  dir?: string;
  install: boolean;
  help: boolean;
}

export function parseCliArgs(argv: string[]): RawArgs {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        template: { type: 'string' },
        prefix: { type: 'string' },
        label: { type: 'string' },
        port: { type: 'string' },
        dir: { type: 'string' },
        'no-install': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    });
  } catch (error) {
    throw new UsageError((error as Error).message);
  }
  const { values, positionals } = parsed;
  if (positionals.length > 1) {
    throw new UsageError(`Expected one addon name, got: ${positionals.join(' ')}`);
  }
  return {
    name: positionals[0],
    template: values.template,
    prefix: values.prefix,
    label: values.label,
    port: values.port,
    dir: values.dir,
    install: !values['no-install'],
    help: values.help ?? false,
  };
}

/**
 * Applies the defaults and checks everything that can be known without touching the target.
 * `resolveDir` turns `--dir` into an absolute path; the caller checks that it is usable.
 */
export function resolveOptions(
  raw: RawArgs,
  state: WorkspaceState,
  resolveDir: (dir: string) => string,
): AddonOptions {
  const { name } = raw;
  if (!name) throw new UsageError('Missing addon name.');
  if (!NAME.test(name)) {
    throw new UsageError(
      `Invalid addon name "${name}". Use lowercase letters, digits and "-" (^[a-z0-9-]+$): it ` +
        `is the name in /ui-addons and the container name addonui-<name>.`,
    );
  }
  const standalone = raw.dir !== undefined;
  if (!standalone && state.addonNames.includes(name)) {
    throw new UsageError(`addons/${name} already exists. Nothing was changed.`);
  }

  const template = raw.template ?? 'full';
  if (!(TEMPLATES as readonly string[]).includes(template)) {
    throw new UsageError(`Unknown template "${template}". Use ${TEMPLATES.join(' or ')}.`);
  }

  const prefix = raw.prefix ?? defaultPrefix(name);
  if (!prefix) {
    throw new UsageError(`"${name}" has no letters to derive a class prefix from; pass --prefix.`);
  }
  if (!PREFIX.test(prefix)) {
    throw new UsageError(
      `Invalid prefix "${prefix}". Tailwind prefixes are lowercase letters a-z only.`,
    );
  }
  // Two addons with one prefix generate the same class names and can override each other. A
  // standalone addon is checked against the workspace too: it may run in the same dashboard.
  if (state.prefixes.includes(prefix)) {
    throw new UsageError(
      `The prefix "${prefix}" is already used by another addon in addons/. Pick another with --prefix.`,
    );
  }

  const label = (raw.label ?? titleCase(name)).trim();
  if (!label) throw new UsageError('The label is empty; pass --label <text>.');
  if (label.length > 40) throw new UsageError('The label is longer than 40 characters.');
  if (UNSAFE_LABEL.test(label)) {
    throw new UsageError(
      `The label "${label}" contains a character that is not allowed (< > { } & " ' \` $ \\ or a control character).`,
    );
  }

  let port: number;
  if (raw.port === undefined) {
    port = freePort(name, state.ports);
  } else {
    port = Number(raw.port);
    if (!/^\d+$/.test(raw.port) || port < 1024 || port > 65535) {
      throw new UsageError(`Invalid port "${raw.port}". Use a number from 1024 to 65535.`);
    }
    if (port === SHELL_PORT) {
      throw new UsageError(`Port ${SHELL_PORT} belongs to the shell's dev server.`);
    }
    if (state.ports.includes(port)) {
      throw new UsageError(`Port ${port} is already used by another addon. Pick another.`);
    }
  }

  return {
    name,
    prefix,
    label,
    template: template as TemplateName,
    port,
    explicitPort: raw.port !== undefined || port !== defaultAddonPort(name),
    dir: standalone ? resolveDir(raw.dir!) : undefined,
    install: raw.install,
  };
}
