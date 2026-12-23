import { LogViewer, RelativeTime, SectionCard } from '@oakestra/ui';

interface LogsCardProps {
  logs: string | undefined;
  filename: string;
  /** When the data was last fetched, in epoch ms. */
  updatedAt: number;
}

export function LogsCard({ logs, filename, updatedAt }: LogsCardProps) {
  return (
    <SectionCard
      // Target of the `#logs` links on the service page, see useScrollToSection.
      id="logs"
      className="scroll-mt-4"
      title="Logs"
      // The viewer shows the time next to its buttons, but not while there is no output.
      description={
        logs ? undefined : (
          <>
            Updated <RelativeTime value={updatedAt} />
          </>
        )
      }
    >
      <LogViewer
        text={logs}
        // The card is already a region called "Logs".
        label="Log output"
        updatedAt={updatedAt}
        downloadAs={filename}
        emptyDescription="Output appears here once the instance has written something."
      />
    </SectionCard>
  );
}
