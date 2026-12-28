import {
  useAddonContext,
  useAddonPath,
  useNotify,
  type AddonCrumbProps,
} from '@oakestra/dashboard-sdk';
import {
  Button,
  CardGrid,
  DisabledReason,
  EmptyState,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  NotFoundState,
  Page,
  Progress,
  QueryState,
  SectionCard,
  StatCard,
  StatGroup,
  StatusBadge,
  formatPercent,
  plural,
} from '@oakestra/ui';
import { TimeSeriesChart } from '@oakestra/ui/chart';
import { useQuery } from '@tanstack/react-query';
import {
  BrainCircuitIcon,
  NetworkIcon,
  PlayIcon,
  RepeatIcon,
  TargetIcon,
  TrendingDownIcon,
} from 'lucide-react';
import { useParams } from 'react-router';

import { latestMetric, type FlProject } from '../data';
import { projectsQuery } from '../queries';
import { roundPercent, STATUS_LABEL, STATUS_TONE } from '../status';

// Shares the page's query, so the crumb costs no extra request.
export function ProjectCrumb({ params }: AddonCrumbProps) {
  const { addonId } = useAddonContext();
  const projects = useQuery(projectsQuery(addonId));
  return projects.data?.find((project) => project.id === params.projectId)?.name ?? 'Project';
}

export function ProjectDetailPage() {
  const { projectId } = useParams();
  const { addonId } = useAddonContext();
  const addonPath = useAddonPath();
  const notify = useNotify();
  // `null` for an id that is not in the list: the query succeeded, the project does not exist.
  const query = useQuery({
    ...projectsQuery(addonId),
    select: (projects) => projects.find((candidate) => candidate.id === projectId) ?? null,
  });
  const project = query.data;

  return (
    <Page
      title={project?.name}
      fallbackTitle="Project"
      loading={query.isPending}
      description={project?.description}
      meta={
        project ? (
          <StatusBadge tone={STATUS_TONE[project.status]} pulse={project.status === 'running'}>
            {STATUS_LABEL[project.status]}
          </StatusBadge>
        ) : null
      }
      actions={
        project ? (
          <DisabledReason
            reason={project.status !== 'running' ? 'The project is not running' : undefined}
          >
            <Button
              disabled={project.status !== 'running'}
              onClick={() => notify.success(`Round ${project.roundsDone + 1} requested`)}
            >
              <PlayIcon aria-hidden />
              Start new round
            </Button>
          </DisabledReason>
        ) : null
      }
    >
      <QueryState query={query} errorTitle="Could not load the project">
        {(found) =>
          found ? (
            <ProjectDetail project={found} />
          ) : (
            <NotFoundState
              title="Project not found"
              back={{ href: addonPath(), label: 'Back to projects' }}
            >
              There is no federated learning project "{projectId ?? ''}".
            </NotFoundState>
          )
        }
      </QueryState>
    </Page>
  );
}

function ProjectDetail({ project }: { project: FlProject }) {
  const latest = latestMetric(project);
  const accuracy = project.metrics.map((metric) => ({
    timestamp: metric.timestamp,
    value: metric.accuracy,
  }));
  const loss = project.metrics.map((metric) => ({
    timestamp: metric.timestamp,
    value: metric.loss,
  }));

  return (
    <>
      <StatGroup>
        <StatCard
          label="Rounds"
          icon={<RepeatIcon />}
          value={`${project.roundsDone}/${project.roundsTotal}`}
          hint={`${roundPercent(project.roundsDone, project.roundsTotal)}% done`}
        />
        <StatCard
          label="Accuracy"
          icon={<TargetIcon />}
          value={latest ? formatPercent(latest.accuracy, 1) : '-'}
          hint={project.model}
        />
        <StatCard
          label="Loss"
          icon={<TrendingDownIcon />}
          value={latest ? latest.loss.toFixed(3) : '-'}
          hint={project.strategy}
        />
        <StatCard label="Learners" value={project.learners.length} icon={<NetworkIcon />} />
      </StatGroup>
      <Progress
        value={roundPercent(project.roundsDone, project.roundsTotal)}
        aria-label="Round progress"
      />
      {project.metrics.length > 0 ? (
        <CardGrid columns={2}>
          <SectionCard title="Accuracy per round">
            <TimeSeriesChart label="Accuracy" unit="percent" data={accuracy} />
          </SectionCard>
          <SectionCard title="Loss per round">
            <TimeSeriesChart
              label="Loss"
              unit={(value) => value.toFixed(2)}
              data={loss}
              variant="line"
            />
          </SectionCard>
        </CardGrid>
      ) : (
        <EmptyState
          icon={<BrainCircuitIcon />}
          title="No rounds yet"
          description="Metrics show up here as soon as the first round is aggregated."
        />
      )}
      <SectionCard
        title="Learners"
        description={`${plural(project.learners.length, 'learner')}, each training on its own cluster.`}
        flush
      >
        {project.learners.length === 0 ? (
          <EmptyState
            size="sm"
            icon={<NetworkIcon />}
            title="No learners"
            description="Learners appear here once a cluster joins the project."
          />
        ) : (
          <ItemGroup>
            {project.learners.map((learner) => (
              <Item key={learner.id}>
                <ItemContent>
                  <ItemTitle>{learner.cluster}</ItemTitle>
                  <ItemDescription>
                    {learner.samples.toLocaleString()} local samples
                  </ItemDescription>
                </ItemContent>
                <ItemActions className="fl:text-muted-foreground fl:text-sm fl:tabular-nums">
                  {learner.lastRound > 0
                    ? `${learner.lastRoundShare}% of round ${learner.lastRound}`
                    : 'Not started'}
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        )}
      </SectionCard>
    </>
  );
}
