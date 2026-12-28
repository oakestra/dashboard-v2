import { hasAnyRole, useCurrentUser } from '@oakestra/dashboard-sdk';
import { ErrorBoundary } from '@oakestra/dashboard-sdk/host';
import { lazy, Suspense } from 'react';
import { useMatch } from 'react-router';

import { useModuleEnabled } from '../../../core/modules';
import { useAddonOperations, useExpireAddonOperations } from '../api/operations';

// Lazy because the layout renders this on every page, and most people never install an addon.
const AddonStatusWatcher = lazy(() =>
  import('./AddonStatusWatcher').then((m) => ({ default: m.AddonStatusWatcher })),
);

/**
 * Announces how installs, disables and reviews ended. Part of the app layout, so leaving the addon
 * manager does not lose the outcome. On other pages it only polls while an operation is open.
 */
export function AddonWatcher() {
  const isAdmin = hasAnyRole(useCurrentUser(), ['Admin']);
  const enabled = useModuleEnabled('addon-manager');
  return isAdmin && enabled ? <WhileNeeded /> : null;
}

function WhileNeeded() {
  const operations = useAddonOperations();
  useExpireAddonOperations();
  // On its own pages it also reports what other admins and the monitor change.
  const onPage = useMatch('/addon-manager/*') !== null;
  if (!onPage && operations.length === 0) return null;
  return (
    // Without it, a failed download of the chunk would take the page down.
    <ErrorBoundary fallback={() => null}>
      <Suspense fallback={null}>
        <AddonStatusWatcher />
      </Suspense>
    </ErrorBoundary>
  );
}
