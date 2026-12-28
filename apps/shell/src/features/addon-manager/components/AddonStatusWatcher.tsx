import { useQuery } from '@tanstack/react-query';

import { useAddonsAdminApi } from '../../../core/addons/addons-admin';
import { installedAddonsQuery } from '../api/queries';
import { useAddonOutcomeToasts } from '../api/use-addon-outcome-toasts';
import { useReviewOutcomes } from '../api/use-review-outcomes';
import { useUiAddonsSync } from '../api/use-ui-addons-sync';

/** Polls the installed addons and reacts to changes, whatever page is open. */
export function AddonStatusWatcher() {
  const api = useAddonsAdminApi();
  const { data, dataUpdatedAt } = useQuery(installedAddonsQuery(api));
  useUiAddonsSync(data);
  useAddonOutcomeToasts(data, dataUpdatedAt);
  useReviewOutcomes();
  return null;
}
