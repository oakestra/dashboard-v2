import { z } from 'zod';

import { list } from './common.ts';

export const organizationMemberSchema = z.looseObject({
  user_id: z.string(),
  roles: list(z.string()),
});

export type OrganizationMember = z.infer<typeof organizationMemberSchema>;

export const organizationSchema = z.looseObject({
  _id: z.string(),
  name: z.string(),
  member: list(organizationMemberSchema),
});

export type Organization = z.infer<typeof organizationSchema>;

export interface OrganizationInput {
  name: string;
  member: { user_id: string; roles: string[] }[];
}

/** Name of the organization every user belongs to unless they log in to another one. */
export const ROOT_ORGANIZATION_NAME = 'root';

const ADMIN_ROLE = 'Admin';

/** Members who hold the Admin role in the organization. */
export function adminCount(organization: Pick<Organization, 'member'>): number {
  return organization.member.filter((member) => member.roles.includes(ADMIN_ROLE)).length;
}

/**
 * Why `userId` cannot have `nextRoles` (`[]` for a removal) in the organization, or null. The root
 * organization always keeps one Admin: only its Admins get back into user and organization
 * management, and the backend stores whatever it is sent.
 */
export function lastAdminBlock(
  organization: Pick<Organization, 'name' | 'member'>,
  userId: string,
  nextRoles: readonly string[],
): string | null {
  if (organization.name !== ROOT_ORGANIZATION_NAME || nextRoles.includes(ADMIN_ROLE)) return null;
  const isAdmin = organization.member.some(
    (member) => member.user_id === userId && member.roles.includes(ADMIN_ROLE),
  );
  return isAdmin && adminCount(organization) <= 1
    ? 'The root organization needs at least one Admin. Make someone else an Admin first.'
    : null;
}
