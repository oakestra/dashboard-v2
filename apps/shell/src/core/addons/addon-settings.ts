import { hasAnyRole, type CurrentUser } from '@oakestra/dashboard-sdk';
import { joinAddonPath } from '@oakestra/dashboard-sdk/host';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import type { ContributionSource } from '../extensions/registry';
import { addonLabel, type AddonEntry } from './addon-registry';
import { useAddonRegistry } from './addon-registry-context';
import { useSessionUser } from './addon-routes';
import { addonSource } from './ui-addons';

/** Where one addon keeps its settings, as the shell lists it. */
export interface AddonSettingsLink {
  addonId: string;
  label: string;
  description: string | undefined;
  href: string;
  source: Extract<ContributionSource, { kind: 'addon' }>;
}

/**
 * Hiding by role is a courtesy: the route's own `roles` decide who may open the page. A missing
 * user sees only links without roles, like every other role filter.
 */
export function addonSettingsLink(
  entry: AddonEntry,
  user: CurrentUser | null,
): AddonSettingsLink | null {
  if (entry.state !== 'loaded') return null;
  const settings = entry.definition.settings;
  if (!settings || !hasAnyRole(user, settings.roles)) return null;
  return {
    addonId: entry.name,
    label: settings.label ?? addonLabel(entry),
    description: settings.description,
    href: joinAddonPath(entry.basePath, settings.path),
    source: addonSource(entry, entry.definition.label),
  };
}

/** Settings links of every loaded addon (linked packages included) the user may see, A to Z. */
export function useAddonSettingsLinks(): AddonSettingsLink[] {
  const registry = useAddonRegistry();
  // The entries object only changes when the registry does; deriving inside the selector would
  // return a new array on every read.
  const entries = useStore(registry, (state) => state.entries);
  const user = useSessionUser();
  return useMemo(
    () =>
      Object.values(entries)
        .map((entry) => addonSettingsLink(entry, user))
        .filter((link): link is AddonSettingsLink => link !== null)
        .sort((a, b) => a.label.localeCompare(b.label)),
    [entries, user],
  );
}
