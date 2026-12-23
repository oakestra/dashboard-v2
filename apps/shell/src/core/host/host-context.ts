import type { HostContextValue, HostLinks } from '@oakestra/dashboard-sdk';
import { SDK_VERSION } from '@oakestra/dashboard-sdk';

import type { LinkedAddon } from '../addons/linked-addons';
import { addonBasePath } from '../addons/ui-addons';
import type { AppConfig } from '../config/config';
import type { Preset } from '../config/preset';
import type { CoreModule } from '../modules';
import { notify } from '../notify/notify';
import { preferenceStore } from '../preferences/store';

/** The parts of the runtime config packages may link to, for useHostLinks(). */
export function hostLinksFromConfig(config: Pick<AppConfig, 'grafanaUrl'>): HostLinks {
  return config.grafanaUrl ? { grafanaUrl: config.grafanaUrl } : {};
}

/**
 * Where each enabled feature is mounted, for usePlatformPath(). `modules` and `linked` are the
 * selection the preset makes (applyPreset). A module's first route is its main page.
 */
export function featurePaths(
  modules: readonly CoreModule[],
  linked: readonly LinkedAddon[],
  addons: Preset['addons'],
): ReadonlyMap<string, string> {
  return new Map([
    ...modules.flatMap(({ id, routes: [main] }): [string, string][] =>
      main ? [[id, `/${main.path ?? ''}`]] : [],
    ),
    ...linked.map(({ name, mount }): [string, string] => [name, mount]),
    ...addons.map(({ name, mount }): [string, string] => [name, mount ?? addonBasePath(name)]),
  ]);
}

export function createHostContextValue(
  values: Omit<HostContextValue, 'sdkVersion' | 'notify' | 'preferences'> &
    Partial<Pick<HostContextValue, 'preferences'>>,
): HostContextValue {
  return { sdkVersion: SDK_VERSION, notify, preferences: preferenceStore, ...values };
}
