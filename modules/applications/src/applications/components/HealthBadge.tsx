import { StatusBadge } from '@oakestra/ui';

import type { ApplicationHealth } from '../health';

export function HealthBadge({ health }: { health: ApplicationHealth }) {
  return (
    <StatusBadge tone={health.tone} stale={health.stale}>
      {health.label}
    </StatusBadge>
  );
}
