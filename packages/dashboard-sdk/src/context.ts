import { createContext, type ComponentType } from 'react';

import type { ExtensionPointId, ExtensionPoints, RenderablePointId } from './extension-points';
import type { PreferenceStore } from './preferences';
import type { SlotProps, SlotSource } from './slot';
import type { CurrentUser, Notify, OakestraApi } from './types';

/** Links to services next to the dashboard, as the deployment configures them. */
export interface HostLinks {
  /** Grafana of the deployment, for monitoring. Absent when the deployment has none. */
  readonly grafanaUrl?: string;
}

/** What the shell provides to every addon. Addons read it through the hooks, not directly. */
export interface HostContextValue {
  /** SDK version the shell was built with. May be newer than the one an addon was built with. */
  readonly sdkVersion: string;
  readonly user: CurrentUser | null;
  readonly api: OakestraApi;
  /**
   * Sends a request to an addon backend with the user's bearer token. The shell only accepts
   * requests on the dashboard's own origin whose path is below `/addon-assets/<name>/api/` and
   * rejects any other URL before sending it. A 401 is returned as it is, without a refresh. This
   * is what useAddonApi() calls; addons use that hook.
   */
  readonly addonBackendFetch: (request: Request) => Promise<Response>;
  readonly notify: Notify;
  /**
   * Whether the deployment enables the feature `id`: a built-in module, a linked or preset addon.
   * Read it through useFeatureEnabled().
   */
  readonly isFeatureEnabled: (id: string) => boolean;
  /** Read it through useHostLinks(). */
  readonly links: HostLinks;
  /** Browser-side storage behind usePreference(). */
  readonly preferences: PreferenceStore;
}

/** Identifies the addon a piece of UI belongs to. Set by the shell around every addon contribution. */
export interface AddonContextValue {
  readonly addonId: string;
  readonly version: string;
  /** Absolute path the addon's routes are mounted at, e.g. `/addons/example`. */
  readonly basePath: string;
}

// These contexts only work if shell and addons share one instance of this module. That is what the
// `@oakestra/dashboard-sdk` singleton entry in `sharedDeps` guarantees.
export const HostContext = createContext<HostContextValue | null>(null);
HostContext.displayName = 'OakestraHostContext';

export const AddonContext = createContext<AddonContextValue | null>(null);
AddonContext.displayName = 'OakestraAddonContext';

/**
 * The shell's slot renderer. The SDK cannot import shell code, so the shell hands its own `Slot`
 * in here and the exported `Slot` delegates to it.
 */
export const SlotRendererContext = createContext<ComponentType<
  SlotProps<RenderablePointId>
> | null>(null);
SlotRendererContext.displayName = 'OakestraSlotRendererContext';

/** One contribution as the shell resolved it for the current user. */
export interface ContributionEntry<P extends ExtensionPointId = ExtensionPointId> {
  readonly item: ExtensionPoints[P];
  readonly source: SlotSource;
  /** Unique among the entries of one point, e.g. as a React key. */
  readonly key: string;
  /**
   * The contributing addon (or `modules/*` package), for building its links and the `addon` of a
   * command context. Absent for core modules.
   */
  readonly addon?: AddonContextValue;
}

/** What the shell knows about all contributions at one moment. Never mutated: a change is a new one. */
export interface ContributionSnapshot {
  /**
   * True while more contributions may still arrive: the first addon discovery has not answered
   * yet, or an addon is still downloading. A page should not treat a missing contribution as gone
   * until this is false.
   */
  readonly loading: boolean;
  /** The contributions to `point` that `user` may see, in display order. */
  select<P extends ExtensionPointId>(
    point: P,
    user: CurrentUser | null,
    context?: object,
  ): readonly ContributionEntry<P>[];
}

export interface ContributionViewProps {
  entry: ContributionEntry<RenderablePointId>;
  /** Spread into the component as its props, like a `<Slot>` context. */
  context: object;
}

/**
 * The shell's contribution registry as the SDK reads it, for the hooks and components that need
 * the contributions themselves (`useContributions`, `SlotTabs`) rather than a rendered `<Slot>`.
 * Shaped for `useSyncExternalStore`.
 */
export interface ContributionHost {
  readonly subscribe: (onChange: () => void) => () => void;
  readonly getSnapshot: () => ContributionSnapshot;
  /**
   * Renders one contribution of a renderable point inside the shell's error boundary, with the
   * contributor's `AddonContext`, exactly as `<Slot>` renders each of its items.
   */
  readonly Contribution: ComponentType<ContributionViewProps>;
}

/**
 * Provided by the shell. Outside a shell (a plain unit test) it is null and pages see no
 * contributions at all.
 */
export const ContributionHostContext = createContext<ContributionHost | null>(null);
ContributionHostContext.displayName = 'OakestraContributionHostContext';
