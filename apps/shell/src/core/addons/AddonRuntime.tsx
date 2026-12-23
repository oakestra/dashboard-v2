import type { ReactNode } from 'react';

import { AddonRetryContext } from './addon-retry-context';
import { useAddonSync } from './use-addon-sync';

/** Runs the addon loader for the whole app and lets the pages below ask it for a retry. */
export function AddonRuntime({ children }: { children: ReactNode }) {
  const retry = useAddonSync();
  return <AddonRetryContext.Provider value={retry}>{children}</AddonRetryContext.Provider>;
}
