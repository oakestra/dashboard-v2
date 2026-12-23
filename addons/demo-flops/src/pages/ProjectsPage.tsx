import { useAddonContext, useAddonPath } from '@oakestra/dashboard-sdk';
import {
  EmptyState,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  MetaList,
  Page,
  Progress,
  QueryState,
  StatCard,
  StatGroup,
  StatusBadge,
  formatPercent,
  plural,
  stretchedLinkClassName,
} from '@oakestra/ui';
import { DataList } from '@oakestra/ui/data-table';
import { useQuery } from '@tanstack/react-query';
import { BrainCircuitIcon, NetworkIcon, TargetIcon } from 'lucide-react';
import { Link } from 'react-router';

import { bestAccuracy, type FlProject } from '../data';
import { projectsQuery } from '../queries';
import { roundPercent, STATUS_LABEL, STATUS_TONE } from '../status';

const searchValue = (project: FlProject) =>
  `${project.name} ${project.model} ${project.learners.map((learner) => learner.cluster).join(' ')}`;

export default function ProjectsPage() {
  const { addonId } = useAddonContext();
  const projects = useQuery(projectsQuery(addonId));
  const addonPath = useAddonPath();

  return (
    <Page
      title="Federated learning"
      description="Models trained across several clusters. The training data stays on each cluster."
    >
      <QueryState query={projects} errorTitle="Could not load the projects" skeleton="list">
        {(data) => {
          const running = data.filter((project) => project.status === 'running');
          const learners = running.reduce((sum, project) => sum + project.learners.length, 0);
          const best = bestAccuracy(data);
          return (
            <>
              <StatGroup>
                <StatCard
                  label="Active projects"
                  value={running.length}
                  icon={<BrainCircuitIcon />}
                />
                <StatCard label="Learners in training" value={learners} icon={<NetworkIcon />} />
                <StatCard
                  label="Best accuracy"
                  value={best === undefined ? '-' : formatPercent(best, 1)}
                  icon={<TargetIcon />}
                />
              </StatGroup>
              <DataList
                label="Federated learning projects"
                noun="project"
                data={data}
                getRowId={(project) => project.id}
                searchValue={searchValue}
                searchPlaceholder="Search projects"
                emptyState={
                  <EmptyState
                    icon={<BrainCircuitIcon />}
                    title="No projects yet"
                    description="Projects appear here once a training run is registered."
                  />
                }
                renderItem={(project) => (
                  <Item>
                    <ItemContent>
                      <ItemTitle>
                        <Link
                          to={addonPath('projects', project.id)}
                          className={stretchedLinkClassName}
                        >
                          {project.name}
                        </Link>
                      </ItemTitle>
                      <ItemDescription>
                        <MetaList size="xs">
                          {project.model}
                          {plural(project.learners.length, 'learner')}
                          {plural(
                            new Set(project.learners.map((learner) => learner.cluster)).size,
                            'cluster',
                          )}
                        </MetaList>
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions className="fl:gap-4">
                      <div className="fl:hidden fl:w-40 fl:space-y-1 fl:sm:block">
                        <Progress
                          value={roundPercent(project.roundsDone, project.roundsTotal)}
                          aria-label={`Rounds of ${project.name}`}
                        />
                        <p className="fl:text-muted-foreground fl:text-xs fl:tabular-nums">
                          Round {project.roundsDone} of {project.roundsTotal}
                        </p>
                      </div>
                      <StatusBadge
                        tone={STATUS_TONE[project.status]}
                        pulse={project.status === 'running'}
                      >
                        {STATUS_LABEL[project.status]}
                      </StatusBadge>
                    </ItemActions>
                  </Item>
                )}
              />
            </>
          );
        }}
      </QueryState>
    </Page>
  );
}
