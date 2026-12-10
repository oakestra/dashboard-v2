import { Button, SectionCard } from '@oakestra/ui';
import { PlusIcon } from 'lucide-react';

const STEPS = [
  ['Create an application', 'A name and a namespace that group your services.'],
  ['Add a service', 'Describe the container image, resources and ports to run.'],
  ['Deploy an instance', 'The scheduler places it on a cluster with enough capacity.'],
] as const;

export function GettingStarted({ onCreate }: { onCreate: () => void }) {
  return (
    <SectionCard
      title="Deploy your first service"
      description="You have no applications yet. Three steps get something running."
      actions={
        <Button onClick={onCreate}>
          <PlusIcon aria-hidden /> New application
        </Button>
      }
      data-testid="getting-started"
    >
      <ol className="grid gap-4 sm:grid-cols-3">
        {STEPS.map(([title, description], index) => (
          <li key={title} className="flex gap-3">
            <span
              aria-hidden
              className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium text-muted-foreground tabular-nums"
            >
              {index + 1}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium">{title}</span>
              <span className="text-sm text-pretty text-muted-foreground">{description}</span>
            </span>
          </li>
        ))}
      </ol>
    </SectionCard>
  );
}
