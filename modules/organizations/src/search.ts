import {
  matchesTokens,
  organizationsQuery,
  readCached,
  searchTokens,
  type CommandContext,
  type CommandResult,
} from '@oakestra/dashboard-sdk';
import { plural } from '@oakestra/ui';
import { BuildingIcon } from 'lucide-react';

const MAX_RESULTS = 12;

export async function searchOrganizations(
  query: string,
  ctx: CommandContext,
): Promise<CommandResult[]> {
  const { addon } = ctx;
  if (!addon) return [];
  const organizations = await readCached(ctx, organizationsQuery(ctx.api));
  const tokens = searchTokens(query);
  return organizations
    .filter((organization) => matchesTokens(tokens, organization.name))
    .slice(0, MAX_RESULTS)
    .map((organization) => ({
      id: organization._id,
      label: organization.name,
      icon: BuildingIcon,
      description: `Organization, ${plural(organization.member.length, 'member')}`,
      path: addon.path(organization._id),
    }));
}
