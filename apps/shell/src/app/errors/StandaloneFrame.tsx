import type { ReactNode } from 'react';

import { OakestraLogo } from '../../components/OakestraLogo';

/**
 * The frame of a message that has the whole window to itself: no sidebar or header around it, so
 * the logo says where the user is. Plain markup, because the config error renders before any
 * provider exists.
 */
export function StandaloneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background flex min-h-svh flex-col items-center justify-center px-(--oak-gutter-x) py-(--oak-gutter-y)">
      <div className="w-full max-w-xl">
        <OakestraLogo className="h-7" />
        {children}
      </div>
    </div>
  );
}
