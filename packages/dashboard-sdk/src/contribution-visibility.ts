import type { ContributionBase, ExtensionPointId } from './extension-points';
import { hasAnyRole } from './permissions';
import type { CurrentUser } from './types';

/**
 * Whether `user` sees a contribution to `point`: its `roles`, then its `visible`. Nav items (and
 * their sub-items) belong to no page, so theirs gets only the user; everywhere else it gets the
 * page's context first. The shell's registry and the test host both decide with this.
 */
export function isContributionVisible(
  point: ExtensionPointId,
  item: ContributionBase,
  user: CurrentUser | null,
  context: object = {},
): boolean {
  if (!hasAnyRole(user, item.roles)) return false;
  const { visible } = item as { visible?: (...args: unknown[]) => unknown };
  if (typeof visible !== 'function') return true;
  try {
    return Boolean(point === 'nav.items' ? visible(user) : visible(context, user));
  } catch (error) {
    // A broken check must not take the page or the sidebar down.
    console.error(`[extensions] visible() of "${item.id}" threw, hiding it`, error);
    return false;
  }
}
