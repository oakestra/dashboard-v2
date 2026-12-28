import { SDK_VERSION, type AddonDefinition } from '@oakestra/dashboard-sdk';
import { parseAddonDefinition, resolveAddonContributions } from '@oakestra/dashboard-sdk/host';

import type { ContributionRegistry } from '../extensions/registry';
import { setEntry, type AddonRegistry } from './addon-registry';
import { errorMessage } from './loader';
import { addonSource, type ResolvedAddon } from './ui-addons';

/**
 * An addon package compiled into the shell (`modules/<name>`), listed in app/modules.ts. It is
 * the same definition a remote build would expose as `./addon`, only imported statically.
 */
export interface LinkedAddon {
  /** The addon name and the preset's module id. */
  name: string;
  /** The package's default export. */
  definition: AddonDefinition;
  /** Top-level path its pages are served at, e.g. `/help`. `/addons/<name>` redirects there. */
  mount: string;
}

/**
 * Linked addons are built together with the shell, so they report the shell's SDK version as their
 * own and no SDK range: there is nothing to be incompatible with.
 */
function resolveLinkedAddon({ name, mount }: LinkedAddon): ResolvedAddon {
  return {
    name,
    version: SDK_VERSION,
    // Nothing to fetch. The loader never loads a linked entry, see AddonLoader.sync.
    entry: '',
    origin: 'linked',
    basePath: mount,
  };
}

/**
 * Validates and registers the linked addons, synchronously and before the first render, so their
 * nav items and pages exist from the start like those of core modules. They go through the same
 * validation as remote addons: an invalid definition becomes a `failed` entry with the reason,
 * never a crash of the whole shell.
 */
export function registerLinkedAddons(
  linked: readonly LinkedAddon[],
  registries: { addons: AddonRegistry; contributions: ContributionRegistry },
): void {
  for (const addon of linked) {
    const resolved = resolveLinkedAddon(addon);
    try {
      const definition = parseAddonDefinition(addon.definition, resolved.name);
      const source = addonSource(resolved, definition.label);
      registries.contributions
        .getState()
        .register(source, resolveAddonContributions(definition, resolved.basePath));
      setEntry(registries.addons, { ...resolved, state: 'loaded', definition });
    } catch (error) {
      console.error(`[addons] linked addon "${resolved.name}" is invalid`, error);
      setEntry(registries.addons, {
        ...resolved,
        state: 'failed',
        reason: 'invalid',
        error: errorMessage(error),
      });
    }
  }
}
