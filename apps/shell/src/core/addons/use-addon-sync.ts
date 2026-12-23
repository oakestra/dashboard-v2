import { SDK_VERSION } from '@oakestra/dashboard-sdk';
import { toast } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';

import { useAuthState } from '../auth/auth-context';
import { useAppConfig } from '../config/config-context';
import { usePreset } from '../config/preset-context';
import { useContributionRegistry } from '../extensions/registry-context';
import { notifyReloadRequired } from '../notify/notify';
import type { RetryAddon } from './addon-retry-context';
import { useAddonRegistry } from './addon-registry-context';
import { getDevOverrides, resolveAddons } from './dev-override';
import { federationRuntime } from './federation-runtime';
import { createAddonLoader } from './loader';
import { fetchAddonManifest } from './manifest';
import { resolvePresetAddons } from './preset-addons';
import { fetchUiAddons, uiAddonsQueryKey, type UiAddon } from './ui-addons';

const upgradeToastId = (name: string) => `addon-upgrade-${name}`;

/**
 * Polls /ui-addons and keeps the addon and contribution registries in sync with it, the preset's
 * addons and the dev overrides. Returns the loader's `retry`.
 */
export function useAddonSync(): RetryAddon {
  const config = useAppConfig();
  const preset = usePreset();
  const addons = useAddonRegistry();
  const contributions = useContributionRegistry();

  const loader = useMemo(
    () =>
      createAddonLoader({
        sdkVersion: SDK_VERSION,
        runtime: federationRuntime,
        fetchManifest: fetchAddonManifest,
        retryDelayMs: config.addonsPollIntervalMs,
        addons,
        contributions,
        onUpgradeAvailable: (runningVersion, next) =>
          notifyReloadRequired(
            upgradeToastId(next.name),
            `A new version of ${next.name} is available`,
            `Reload the page to switch from ${runningVersion} to ${next.version}.`,
          ),
        onUpgradeSettled: (name) => toast.dismiss(upgradeToastId(name)),
      }),
    [addons, contributions, config.addonsPollIntervalMs],
  );

  // Read once per page load: overrides only change through the URL, which reloads the page anyway.
  const overrides = useMemo(() => getDevOverrides(), []);
  const presetAddons = useMemo(() => resolvePresetAddons(preset), [preset]);
  const discovery = preset.addonDiscovery;
  // Preset addons and dev overrides, which load without the addons manager.
  const localAddons = useMemo(
    () => resolveAddons([], overrides, { preset: presetAddons }),
    [overrides, presetAddons],
  );

  // Addon UIs only render behind requireAuth, so the login and password reset pages neither poll
  // nor run addon code next to the password field.
  const authenticated = useAuthState((state) => state.status === 'authenticated');

  const query = useQuery({
    queryKey: uiAddonsQueryKey,
    // With discovery off this never touches the network. It still runs so that a preset addon
    // whose server was down at load time gets retried on the poll interval.
    queryFn: ({ signal }) =>
      discovery ? fetchUiAddons(config.uiAddonsUrl, signal) : Promise.resolve<UiAddon[]>([]),
    enabled: authenticated,
    refetchInterval: config.addonsPollIntervalMs,
    retry: false,
    // Unavailability is an expected state (addons engine not installed), not an error to toast.
    meta: { silent: true },
  });

  const { data, isError, dataUpdatedAt, errorUpdatedAt } = query;

  useEffect(() => {
    if (!authenticated) return;
    if (isError) addons.setState({ availability: 'unavailable' });
    // With discovery off a missing addon isn't an outage, and pages word the two differently.
    else if (data) addons.setState({ availability: discovery ? 'available' : 'disabled' });

    // Without a list yet (pending, or no manager at all, the usual local dev setup) preset addons
    // and overrides load on their own. During a later outage `data` is the last list received, so
    // nothing disappears.
    if (!data && localAddons.length === 0) return;
    void loader.sync(data ? resolveAddons(data, overrides, { preset: presetAddons }) : localAddons);
    // The timestamps make every poll sync, answered or failed: structural sharing keeps `data`
    // identical while the list does not change, but failed addons still have to be retried.
  }, [
    authenticated,
    data,
    dataUpdatedAt,
    isError,
    errorUpdatedAt,
    discovery,
    loader,
    localAddons,
    overrides,
    presetAddons,
    addons,
  ]);

  return useCallback((name) => void loader.retry(name), [loader]);
}
