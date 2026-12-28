import { Button, EmptyState, Inline } from '@oakestra/ui';
import { CircleAlertIcon, Loader2Icon } from 'lucide-react';

/**
 * Stands in for the first instance of a requested service, which the backend only adds once the
 * scheduler has placed it. After the timeout it offers to send the request again.
 */
export function SchedulerWait({
  timedOut,
  framed,
  checking,
  requesting,
  onCheck,
  onRequest,
}: {
  timedOut: boolean;
  /** Draws a frame, where no list around it does. */
  framed?: boolean;
  checking: boolean;
  requesting: boolean;
  onCheck: () => void;
  onRequest: () => void;
}) {
  if (!timedOut) {
    return (
      <EmptyState
        framed={framed}
        icon={<Loader2Icon className="animate-spin" />}
        title="Waiting for the scheduler"
        description="The instance appears here once it is placed on a node."
      />
    );
  }
  return (
    <EmptyState
      framed={framed}
      icon={<CircleAlertIcon />}
      title="The scheduler has not answered for 5 minutes"
      description="The request may be lost. A late answer still shows up here."
      actions={
        <Inline>
          <Button pending={requesting} onClick={onRequest}>
            Request again
          </Button>
          <Button variant="outline" pending={checking} onClick={onCheck}>
            Check again
          </Button>
        </Inline>
      }
    />
  );
}
