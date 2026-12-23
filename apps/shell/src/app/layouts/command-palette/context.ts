import {
  buildAddonPath,
  type CommandContext,
  type CurrentUser,
  type HostContextValue,
} from '@oakestra/dashboard-sdk';
import { assertAppPath } from '@oakestra/dashboard-sdk/host';
import type { QueryClient } from '@tanstack/react-query';

import type { ContributionSource } from '../../../core/extensions/registry';

export interface CommandHost {
  host: Pick<HostContextValue, 'api' | 'notify' | 'isFeatureEnabled'>;
  user: CurrentUser;
  queryClient: QueryClient;
  navigate: (path: string) => void;
}

/** The context of one contribution. The palette itself sits outside every addon's tree. */
export function commandContextFor(
  { host, user, queryClient, navigate }: CommandHost,
  source: ContributionSource,
): CommandContext {
  const context: CommandContext = {
    api: host.api,
    notify: host.notify,
    isFeatureEnabled: host.isFeatureEnabled,
    user,
    queryClient,
    navigate: (path) => {
      assertAppPath(path);
      navigate(path);
    },
  };
  if (source.kind !== 'addon') return context;
  const { addonId, basePath } = source.addon;
  return {
    ...context,
    addon: {
      addonId,
      basePath,
      path: (...segments) => buildAddonPath(basePath, ...segments),
    },
  };
}
