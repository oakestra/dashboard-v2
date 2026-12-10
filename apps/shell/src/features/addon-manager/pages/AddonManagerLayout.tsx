import { useSearchParam } from '@oakestra/dashboard-sdk';
import { Button, Page, TabCount, TabNav, TabNavLink } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { PlusIcon } from 'lucide-react';
import { Outlet, useMatch } from 'react-router';

import { useAddonsAdminApi } from '../../../core/addons/addons-admin';
import { installedAddonsQuery, marketplaceAddonsQuery } from '../api/queries';
import { useInstallOutcomeToasts } from '../api/use-install-outcome-toasts';
import { useReviewOutcomes } from '../api/use-review-outcomes';
import { useUiAddonsSync } from '../api/use-ui-addons-sync';
import { RegisterAddonDialog } from '../components/RegisterAddonDialog';
import { INSTALLED_PATH, MARKETPLACE_PATH } from '../paths';

const TABS = [
  { to: INSTALLED_PATH, label: 'Installed' },
  { to: MARKETPLACE_PATH, label: 'Marketplace' },
] as const;

export function AddonManagerLayout() {
  // Mounted for both tabs, so a status change is noticed whichever tab is open (the pages share
  // this query and its polling).
  const api = useAddonsAdminApi();
  const installed = useQuery(installedAddonsQuery(api));
  const marketplace = useQuery(marketplaceAddonsQuery(api));
  const counts = {
    [INSTALLED_PATH]: installed.data?.length,
    [MARKETPLACE_PATH]: marketplace.data?.length,
  };
  const hasProblem = installed.data?.some(
    (addon) => addon.status === 'failed' || addon.status === 'partially_active',
  );
  // The dialog is driven by a search param so the marketplace's empty state can open it too.
  const onMarketplace = useMatch(MARKETPLACE_PATH) !== null;
  const [register, setRegister] = useSearchParam('register');
  useUiAddonsSync(installed.data);
  useInstallOutcomeToasts(installed.data);
  useReviewOutcomes();

  const tabs = (
    <TabNav aria-label="Addon sections">
      {TABS.map((tab) => (
        <TabNavLink key={tab.to} href={tab.to}>
          {tab.label}
          <TabCount
            count={counts[tab.to]}
            tone={tab.to === INSTALLED_PATH && hasProblem ? 'warning' : 'neutral'}
            toneLabel="Some addons need attention"
          />
        </TabNavLink>
      ))}
    </TabNav>
  );

  return (
    <Page
      title="Addons"
      tabs={tabs}
      actions={
        onMarketplace ? (
          <Button onClick={() => setRegister('1')}>
            <PlusIcon aria-hidden />
            Register addon
          </Button>
        ) : undefined
      }
    >
      <Outlet />
      <RegisterAddonDialog
        open={onMarketplace && register === '1'}
        onOpenChange={(open) => setRegister(open ? '1' : '')}
      />
    </Page>
  );
}
