import { useCurrentUser, useOakestraApi } from '@oakestra/dashboard-sdk';
import { Page, QueryState, SectionCard, SettingRow, Stack } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';

import { profileQuery } from '../api/queries';
import { AccountCard } from '../components/AccountCard';
import { ChangePasswordDialog } from '../components/ChangePasswordDialog';
import { RolesCard } from '../components/RolesCard';

export function ProfilePage() {
  // The app layout only renders pages while a user is logged in.
  const user = useCurrentUser()!;
  const api = useOakestraApi();
  const profile = useQuery(profileQuery(api, user.username));

  return (
    <Page width="readable" title="Profile" description="Your account and what you can do with it.">
      <QueryState query={profile} errorTitle="Could not load your profile" skeleton="detail">
        {(data) => (
          <Stack gap="lg">
            <AccountCard profile={data} user={user} />
            <SectionCard title="Security">
              <SettingRow label="Password" description="Change the password you log in with.">
                {() => <ChangePasswordDialog username={user.username} />}
              </SettingRow>
            </SectionCard>
            {/* Roles from the profile are fresher than the token's, which only change on refresh. */}
            <RolesCard roles={data.roles ?? user.roles} />
          </Stack>
        )}
      </QueryState>
    </Page>
  );
}
