import { useQueryClient, type Query } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { DataRouter } from 'react-router';

import { uiAddonsQueryKey } from '../core/addons/ui-addons';
import { useAuthSession } from '../core/auth/auth-context';
import { LOGIN_PATH, loginPath, safeRedirectTarget } from '../core/auth/guards';
import { sameIdentity } from '../core/auth/session';
import { withoutBasename } from '../core/base-path';
import { notify } from '../core/notify/notify';

const PUBLIC_PATHS = [LOGIN_PATH, '/reset-password', '/resetPassword'];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** The addon list is not user data, and the poll would only fetch it again. */
const isUserData = (query: Query) => query.queryKey[0] !== uiAddonsQueryKey[0];

/**
 * Moves the page along with the session, whichever tab changed it:
 *
 * - The session ended (logout, rejected refresh token): go to the login page.
 * - Someone logged in while the login page is shown: go where the login was asked for.
 * - The session belongs to someone else than before: go to the start page.
 *
 * It navigates first and then drops the previous user's cached queries, so the next user never
 * sees them.
 */
export function SessionWatcher({ router }: { router: DataRouter }) {
  const auth = useAuthSession();
  const queryClient = useQueryClient();

  useEffect(() => auth.watchOtherTabs(window), [auth]);

  useEffect(() => {
    // Whose data the cache may hold. Outlives a logout, whose cleanup may still be pending when the
    // next login arrives from another tab.
    let lastUser = auth.store.getState().user;

    async function leave(target: string | null) {
      if (target) await router.navigate(target, { replace: true });
    }

    async function onSessionEnded(expired: boolean, target: string | null) {
      if (expired) {
        notify.error('Your session has expired', {
          description: 'Log in again to continue.',
          id: 'session-expired',
        });
      }
      await leave(target);
      // Logged in again meanwhile (another tab): the data is still theirs, or onUserSwitched drops it.
      if (auth.store.getState().user) return;
      queryClient.removeQueries({ predicate: isUserData });
      queryClient.getMutationCache().clear();
    }

    async function onUserSwitched(target: string | null) {
      await leave(target);
      queryClient.getMutationCache().clear();
      queryClient.removeQueries({ type: 'inactive', predicate: isUserData });
      // Queries on screen (the start page may have been open already) would keep showing their old
      // result after a removal; a reset empties and refetches them.
      await queryClient.resetQueries({ predicate: isUserData });
    }

    return auth.store.subscribe(({ user, lastLogoutReason }, previous) => {
      if (user === previous.user) return;
      const { search, hash, ...location } = router.state.location;
      const pathname = withoutBasename(location.pathname);

      if (!user) {
        const target = isPublicPath(pathname)
          ? null
          : lastLogoutReason === 'user'
            ? LOGIN_PATH
            : loginPath(pathname + search + hash);
        void onSessionEnded(lastLogoutReason === 'expired', target);
        return;
      }

      const switched = lastUser !== null && !sameIdentity(lastUser, user);
      lastUser = user;
      const target =
        pathname === LOGIN_PATH
          ? safeRedirectTarget(new URLSearchParams(search).get('redirectTo'))
          : switched && !isPublicPath(pathname)
            ? '/'
            : null;
      void (switched ? onUserSwitched(target) : leave(target));
    });
  }, [auth, queryClient, router]);

  return null;
}
