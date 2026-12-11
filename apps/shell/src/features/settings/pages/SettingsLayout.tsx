import { Page } from '@oakestra/ui';
import { Outlet } from 'react-router';

export function SettingsLayout() {
  return (
    <Page title="Settings">
      <Outlet />
    </Page>
  );
}
