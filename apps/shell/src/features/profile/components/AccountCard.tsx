import type { User } from '@oakestra/api';
import { ROOT_ORGANIZATION_NAME } from '@oakestra/api';
import { usePermissions, type CurrentUser } from '@oakestra/dashboard-sdk';
import {
  Fact,
  FactList,
  SectionCard,
  captionClassName,
  formatDate,
  formatDateTime,
  parseLegacyDate,
} from '@oakestra/ui';

import { ChangeEmailDialog } from './ChangeEmailDialog';

export function AccountCard({ profile, user }: { profile: User; user: CurrentUser }) {
  // The backend lets only admins change user records, including their own.
  const canEditEmail = usePermissions().hasRole('Admin');
  const created = parseLegacyDate(profile.created_at);

  return (
    <SectionCard title="Account">
      <FactList labelWidth="lg" className="gap-y-3">
        <Fact label="Username">
          <span data-testid="account-username">{profile.name}</span>
        </Fact>
        <Fact label="Organization">
          <span data-testid="account-organization">
            {user.organizationName ?? ROOT_ORGANIZATION_NAME}
          </span>
        </Fact>
        <Fact label="Member since">
          <span data-testid="account-member-since">
            {created ? (
              <time dateTime={created.toISOString()} title={formatDateTime(created)}>
                {formatDate(created)}
              </time>
            ) : (
              (profile.created_at ?? '-')
            )}
          </span>
        </Fact>
        <Fact label="Email">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span data-testid="account-email" className="min-w-0 wrap-anywhere">
              {profile.email || '-'}
            </span>
            {canEditEmail ? (
              <ChangeEmailDialog username={user.username} email={profile.email} />
            ) : (
              <span className={captionClassName}>Ask an administrator to change it.</span>
            )}
          </span>
        </Fact>
      </FactList>
    </SectionCard>
  );
}
