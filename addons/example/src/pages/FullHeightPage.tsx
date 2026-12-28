import { Page } from '@oakestra/ui';

const LINES = Array.from({ length: 200 }, (_, index) => `Line ${index + 1}`);

export default function FullHeightPage() {
  return (
    <Page
      title="Full-height page"
      description="The list scrolls inside its frame, the page around it stays put."
      fill
    >
      {/* With less room than the minimum height, the dashboard's panel scrolls instead. */}
      <div
        data-testid="example-fill"
        className="ex:flex ex:min-h-64 ex:flex-col ex:rounded-lg ex:border ex:text-sm"
      >
        <div
          role="region"
          aria-label="Lines"
          // Keyboard users need focus on a scrollable region to scroll it.
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          className="ex:min-h-0 ex:flex-1 ex:overflow-y-auto ex:px-4 ex:py-2"
        >
          <ul>
            {LINES.map((line) => (
              <li key={line} className="ex:py-1">
                {line}
              </li>
            ))}
          </ul>
        </div>
        <p className="ex:border-t ex:px-4 ex:py-2 ex:text-muted-foreground">{LINES.length} lines</p>
      </div>
    </Page>
  );
}
