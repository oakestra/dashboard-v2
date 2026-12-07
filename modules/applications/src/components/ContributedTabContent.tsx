import { Slot, type SlotProps, type SlotSource } from '@oakestra/dashboard-sdk';
import { SourceTag, TabsContent, TabsTrigger } from '@oakestra/ui';
import { useEffect, type ComponentProps, type ReactNode } from 'react';

type TabPoint = 'application.detail.tabs' | 'service.detail.tabs';
type TabSlotProps<P extends TabPoint> = Omit<SlotProps<P>, 'render' | 'empty' | 'wrap'>;

// TypeScript won't spread a generic `SlotProps<P>` back into `Slot` (the context prop is a
// conditional type). Both points contribute the same `Tab` shape, so a loosely typed `Slot` is safe.
const TabSlot = Slot as unknown as (props: {
  point: TabPoint;
  context?: unknown;
  render: (tab: { id: string; label: string }, content: ReactNode, source: SlotSource) => ReactNode;
}) => ReactNode;

// Trigger and panel of a contributed tab must agree on its value.
const tabValue = (sourceId: string, tabId: string) => `${sourceId}:${tabId}`;

/** The triggers of the tabs contributed to `point`, for inside the page's `TabsList`. */
export function ContributedTabTriggers<P extends TabPoint>(props: TabSlotProps<P>) {
  return (
    <TabSlot
      {...props}
      render={(tab, _content, source) => (
        <TabsTrigger value={tabValue(source.id, tab.id)}>
          {tab.label}
          {source.remote ? (
            <SourceTag name={source.displayName ?? source.id} version={source.version} />
          ) : null}
        </TabsTrigger>
      )}
    />
  );
}

/** The panels of the tabs contributed to `point`; `onRemoved` as for `ContributedTabContent`. */
export function ContributedTabPanels<P extends TabPoint>({
  onRemoved,
  ...props
}: TabSlotProps<P> & { onRemoved: (value: string) => void }) {
  return (
    <TabSlot
      {...props}
      render={(tab, content, source) => (
        <ContributedTabContent value={tabValue(source.id, tab.id)} onRemoved={onRemoved}>
          {content}
        </ContributedTabContent>
      )}
    />
  );
}

interface ContributedTabContentProps extends ComponentProps<typeof TabsContent> {
  /** Called when the tab goes away, with its value, so the page can leave it if selected. */
  onRemoved: (value: string) => void;
}

/**
 * The panel of a tab contributed through a slot. An addon can disappear at runtime, and tabs do not
 * notice when the selected value stops existing: the page would be left with an empty panel.
 */
export function ContributedTabContent({ value, onRemoved, ...props }: ContributedTabContentProps) {
  useEffect(() => () => onRemoved(value), [value, onRemoved]);
  return <TabsContent value={value} {...props} />;
}
