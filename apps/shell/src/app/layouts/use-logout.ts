import { useAuthSession } from '../../core/auth/auth-context';
import { useConfirmLeave } from './ShellPageChrome';

/** Logging out unmounts the page at once, so unsaved changes have to be asked about first. */
export function useLogout(): () => Promise<void> {
  const auth = useAuthSession();
  const confirmLeave = useConfirmLeave();
  return async () => {
    if (await confirmLeave()) auth.logout('user');
  };
}
