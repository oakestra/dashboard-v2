import { useAddonPath } from '@oakestra/dashboard-sdk';
import { Button, captionClassName } from '@oakestra/ui';
import { Link } from 'react-router';

import { formatIntensity, formatKg, formatKw, summarize } from '../estimate';
import { useFootprints } from '../use-footprints';

export function FootprintWidget() {
  const addonPath = useAddonPath();
  const { footprints } = useFootprints();
  if (!footprints) return null;
  const fleet = summarize(footprints);

  return (
    <div className="co:space-y-1">
      <p className="co:text-sm co:text-muted-foreground">CO2, last 24 h</p>
      <p className="co:text-2xl co:leading-8 co:font-semibold co:tracking-tight co:tabular-nums">
        {fleet.reporting > 0 ? formatKg(fleet.co2KgDay) : 'No estimate'}
      </p>
      <p className="co:text-sm co:text-muted-foreground">
        {fleet.greenest
          ? `Greenest: ${fleet.greenest.name} at ${formatIntensity(fleet.greenest.intensity)}.`
          : 'No cluster is reporting.'}{' '}
        Estimate, demo data.
      </p>
      <Button asChild variant="outline" size="sm" className="co:mt-2">
        <Link to={addonPath()}>Open carbon and energy</Link>
      </Button>
    </div>
  );
}

export function EnergyWidget({ clusterId }: { clusterId: string }) {
  const { footprints } = useFootprints();
  const footprint = footprints?.find((f) => f.clusterId === clusterId);
  if (!footprint) return null;

  if (footprint.kind !== 'estimate') {
    return <p className="co:text-sm co:text-muted-foreground">{footprint.reason}</p>;
  }
  const { estimate } = footprint;
  return (
    <div className="co:space-y-2">
      <dl className="co:grid co:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] co:gap-3 co:text-sm">
        <Figure label="Power" value={formatKw(estimate.powerKw)} />
        <Figure label="Grid intensity" value={formatIntensity(estimate.intensity)} />
        <Figure label="CO2 per day" value={formatKg(estimate.co2KgDay)} />
      </dl>
      <p className={captionClassName}>Estimate, demo data.</p>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="co:text-muted-foreground">{label}</dt>
      <dd className="co:font-medium co:tabular-nums">{value}</dd>
    </div>
  );
}
