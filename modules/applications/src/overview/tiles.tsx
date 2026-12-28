import { isAbnormalTone } from '@oakestra/api';
import { useAddonPath } from '@oakestra/dashboard-sdk';
import { StatCard, plural } from '@oakestra/ui';
import { ActivityIcon, BoxesIcon, BoxIcon } from 'lucide-react';
import { Link } from 'react-router';

import { useOverviewData, type OverviewData } from './data';

// Overview tiles (`home.widgets`, size `stat`). Every tile opens the applications list: services
// and instances have no list of their own outside an application. On a load error they stop
// loading and show what they have; the recent applications section explains the error.

/** The hint of a tile whose number leaves out applications that could not be loaded. */
function incompleteHint({ missingServices }: OverviewData): string | undefined {
  return missingServices.size > 0
    ? `${plural(missingServices.size, 'application')} not loaded`
    : undefined;
}

export function ApplicationsTile() {
  const addonPath = useAddonPath();
  const data = useOverviewData();
  const { applications, services, applicationsLoading, error } = data;
  return (
    <StatCard
      asChild
      label="Applications"
      value={applications.length}
      icon={<BoxesIcon />}
      hint={incompleteHint(data) ? 'Some services not loaded' : plural(services.length, 'service')}
      loading={applicationsLoading && !error}
    >
      <Link to={addonPath()} />
    </StatCard>
  );
}

export function ServicesTile() {
  const addonPath = useAddonPath();
  const data = useOverviewData();
  const { services, attention, servicesLoading, error } = data;
  const undeployed = attention.filter((item) => item.state.tone === 'neutral').length;
  const problems = attention.filter((item) => isAbnormalTone(item.state.tone));
  const incomplete = incompleteHint(data);
  return (
    <StatCard
      asChild
      label="Services"
      value={incomplete && services.length === 0 ? '-' : services.length}
      icon={<BoxIcon />}
      tone={
        problems.some((item) => item.state.tone === 'destructive')
          ? 'destructive'
          : problems.length > 0
            ? 'warning'
            : undefined
      }
      hint={
        incomplete ??
        (problems.length > 0
          ? `${problems.length} need${problems.length === 1 ? 's' : ''} attention`
          : undeployed > 0
            ? `${undeployed} not deployed`
            : services.length === 0
              ? 'No services yet'
              : 'All deployed')
      }
      loading={servicesLoading && !error}
    >
      <Link to={addonPath()} />
    </StatCard>
  );
}

export function InstancesTile() {
  const addonPath = useAddonPath();
  const data = useOverviewData();
  const { instances, servicesLoading, error } = data;
  const incomplete = incompleteHint(data);
  const { total, running, pending, failed, stale, other } = instances;
  // Finished one-shot instances are not supposed to run any more.
  const expected = total - instances.completed;
  const hint =
    incomplete ??
    (total === 0
      ? 'No instances yet'
      : [
          pending > 0 ? `${pending} pending` : null,
          failed > 0 ? `${failed} failed` : null,
          stale > 0 ? `${stale} last known` : null,
          other > 0 ? `${other} unknown` : null,
        ]
          .filter(Boolean)
          .join(', ') || (expected === 0 ? 'All completed' : 'All running'));
  return (
    <StatCard
      asChild
      label="Instances"
      value={incomplete && total === 0 ? '-' : `${running}/${expected}`}
      icon={<ActivityIcon />}
      tone={failed > 0 ? 'destructive' : pending > 0 ? 'info' : undefined}
      hint={hint}
      loading={servicesLoading && !error}
    >
      <Link to={addonPath()} />
    </StatCard>
  );
}
