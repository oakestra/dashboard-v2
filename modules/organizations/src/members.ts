import { lastAdminBlock, type Organization, type OrganizationMember } from '@oakestra/api';

/**
 * Why `member` cannot be removed, or null. Removing yourself would cut off the current session.
 */
export function removalBlock(
  organization: Organization,
  member: OrganizationMember,
  isSelf: boolean,
): string | null {
  if (isSelf) return 'You cannot remove yourself from the organization.';
  return lastAdminBlock(organization, member.user_id, []);
}

/**
 * Why the organization cannot be deleted, or null. A token that names a missing organization
 * breaks the session: the backend creates an account, then fails to add it to the organization.
 */
export function deletionBlock(
  organization: Organization,
  sessionOrganizationId: string | null | undefined,
): string | null {
  return organization._id === sessionOrganizationId
    ? 'You are logged in to this organization. Log in to another one to delete it.'
    : null;
}

/** One change to the member list, independent of the list it was decided on. */
export type MemberChange =
  | { kind: 'add'; userId: string; roles: string[] }
  | { kind: 'set-roles'; userId: string; roles: string[] }
  | { kind: 'remove'; userId: string };

/** The member list after `change`. Throws when the organization no longer allows it. */
export function applyMemberChange(
  organization: Organization,
  change: MemberChange,
): OrganizationMember[] {
  const { userId } = change;
  const isMember = organization.member.some((member) => member.user_id === userId);
  if (change.kind === 'add') {
    // Added by someone else meanwhile: do not overwrite the roles they set.
    if (isMember) throw new Error('This user is already a member.');
    return [...organization.member, { user_id: userId, roles: change.roles }];
  }
  const blocked = lastAdminBlock(
    organization,
    userId,
    change.kind === 'set-roles' ? change.roles : [],
  );
  if (blocked) throw new Error(blocked);
  if (change.kind === 'remove') {
    return organization.member.filter((member) => member.user_id !== userId);
  }
  if (!isMember) throw new Error('This user is no longer a member.');
  return organization.member.map((member) =>
    member.user_id === userId ? { ...member, roles: change.roles } : member,
  );
}
