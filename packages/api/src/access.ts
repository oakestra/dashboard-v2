import type { Application } from './models/application.ts';

/**
 * Whether the pages of an application and its services open for `user`. The backend scopes the
 * detail endpoints to the owner, Admins included, although an Admin's lists hold everyone's, so a
 * link to somebody else's service opens on a 404.
 */
export function canOpenApplication(
  application: Pick<Application, 'userId'>,
  user: { readonly username: string } | null,
): boolean {
  return user !== null && application.userId === user.username;
}
