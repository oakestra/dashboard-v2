import type { AddonContextValue, Contributions, ExtensionPointId } from '@oakestra/dashboard-sdk';
import type {
  RegisteredContributions,
  ResolvedContribution as ResolvedSdkContribution,
} from '@oakestra/dashboard-sdk/host';
import { createStore, type StoreApi } from 'zustand/vanilla';

/**
 * Where a set of contributions came from. Core feature modules and addons go through the same
 * registry, so nav, slots and permission filtering never need to special-case either of them.
 */
export type ContributionSource =
  | { kind: 'core'; id: string; label: string }
  | {
      kind: 'addon';
      id: string;
      label: string;
      addon: AddonContextValue;
      /** Loaded at runtime. `kind` cannot tell: linked packages are addons too. */
      remote?: boolean;
      displayName?: string;
      /** Remote addons only: a linked package reports the SDK version, which means nothing here. */
      version?: string;
    };

export type RegisteredSource = RegisteredContributions<ContributionSource>;
export type ResolvedContribution<P extends ExtensionPointId> = ResolvedSdkContribution<
  P,
  ContributionSource
>;

export interface ContributionRegistryState {
  sources: Readonly<Record<string, RegisteredSource>>;
  register(source: ContributionSource, contributions: Contributions): void;
  unregister(sourceKey: string): void;
}

export type ContributionRegistry = StoreApi<ContributionRegistryState>;

/** Core module "home" and addon "home" must not overwrite each other. */
export function sourceKey(source: Pick<ContributionSource, 'kind' | 'id'>): string {
  return `${source.kind}:${source.id}`;
}

/** The key a preset's `nav.items` uses for a top-level nav item, e.g. `core:settings:settings`. */
export function navItemKey(
  source: Pick<ContributionSource, 'kind' | 'id'>,
  itemId: string,
): string {
  return `${sourceKey(source)}:${itemId}`;
}

export function createContributionRegistry(): ContributionRegistry {
  let sequence = 0;
  return createStore<ContributionRegistryState>()((set) => ({
    sources: {},
    register: (source, contributions) =>
      set((state) => ({
        sources: {
          ...state.sources,
          [sourceKey(source)]: { source, contributions, sequence: sequence++ },
        },
      })),
    unregister: (key) =>
      set((state) => {
        if (!(key in state.sources)) return state;
        const { [key]: _removed, ...rest } = state.sources;
        return { sources: rest };
      }),
  }));
}
