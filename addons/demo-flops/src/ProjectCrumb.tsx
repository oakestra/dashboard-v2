import { useAddonContext, type AddonCrumbProps } from '@oakestra/dashboard-sdk';
import { useQuery } from '@tanstack/react-query';

import { projectsQuery } from './queries';

// Shares the page's query, so the crumb costs no extra request. Not in the page's file, which
// would then load with the addon.
export function ProjectCrumb({ params }: AddonCrumbProps) {
  const { addonId } = useAddonContext();
  const projects = useQuery(projectsQuery(addonId));
  return projects.data?.find((project) => project.id === params.projectId)?.name ?? 'Project';
}
