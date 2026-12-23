import {
  matchesTokens,
  readCached,
  searchTokens,
  usersQuery,
  type CommandContext,
  type CommandResult,
} from '@oakestra/dashboard-sdk';
import { UserIcon } from 'lucide-react';

const MAX_RESULTS = 12;

export async function searchUsers(query: string, ctx: CommandContext): Promise<CommandResult[]> {
  const { addon } = ctx;
  if (!addon) return [];
  const users = await readCached(ctx, usersQuery(ctx.api));
  const tokens = searchTokens(query);
  return users
    .filter((user) => matchesTokens(tokens, user.name, user.email))
    .slice(0, MAX_RESULTS)
    .map((user) => ({
      id: user._id,
      label: user.name,
      icon: UserIcon,
      description: user.email ? `User, ${user.email}` : 'User',
      // Users have no page of their own, so the result is the list searched for them.
      path: addon.path({ search: { q: user.name } }),
    }));
}
