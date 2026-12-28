import type {
  ContributionEntry,
  ContributionHost,
  ContributionSnapshot,
  ContributionViewProps,
} from '@oakestra/dashboard-sdk';
import { contributionLabel, selectContributions } from '@oakestra/dashboard-sdk/host';
import type { ComponentType } from 'react';

import type { AddonRegistry, AddonRegistryState } from '../addons/addon-registry';
import { ContributionBoundary } from './ContributionBoundary';
import { sourceKey, type ContributionRegistry, type ContributionSource } from './registry';

/**
 * Discovery has not answered yet, or an addon is still downloading. Both can still bring
 * contributions, so a page must not conclude that one it was asked for does not exist.
 */
export function addonsLoading({ availability, entries }: AddonRegistryState): boolean {
  return (
    availability === 'pending' || Object.values(entries).some((entry) => entry.state === 'loading')
  );
}

function ContributionView({ entry, context }: ContributionViewProps) {
  // The entries come from this shell's registry, so the source is the shell's own type, the one
  // with the AddonContext value the boundary provides.
  const source = entry.source as ContributionSource;
  const { component: Contribution } = entry.item as { component: ComponentType<object> };
  return (
    // A crash belongs to what the contribution was showing, see Slot.
    <ContributionBoundary
      source={source}
      label={contributionLabel(entry.item)}
      resetKey={JSON.stringify(context)}
    >
      <Contribution {...context} />
    </ContributionBoundary>
  );
}

/**
 * The registries as the SDK reads them (`useContributions`, `SlotTabs`). One snapshot per state
 * of the two stores, so `useSyncExternalStore` sees a stable value between changes.
 */
export function createContributionHost(
  contributions: ContributionRegistry,
  addons: AddonRegistry,
): ContributionHost {
  let cache:
    | {
        sources: ReturnType<ContributionRegistry['getState']>['sources'];
        addonState: AddonRegistryState;
        snapshot: ContributionSnapshot;
      }
    | undefined;

  const getSnapshot = (): ContributionSnapshot => {
    const { sources } = contributions.getState();
    const addonState = addons.getState();
    if (cache?.sources === sources && cache.addonState === addonState) return cache.snapshot;
    const snapshot: ContributionSnapshot = {
      loading: addonsLoading(addonState),
      select: (point, user, context) =>
        selectContributions(sources, point, user, context).map(
          ({ item, source }): ContributionEntry<typeof point> => ({
            item,
            source,
            key: `${sourceKey(source)}:${item.id}`,
            addon: source.kind === 'addon' ? source.addon : undefined,
          }),
        ),
    };
    cache = { sources, addonState, snapshot };
    return snapshot;
  };

  return {
    subscribe: (onChange) => {
      const stopContributions = contributions.subscribe(onChange);
      const stopAddons = addons.subscribe(onChange);
      return () => {
        stopContributions();
        stopAddons();
      };
    },
    getSnapshot,
    Contribution: ContributionView,
  };
}
