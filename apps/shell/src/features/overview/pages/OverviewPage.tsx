import type { SlotSource, Widget, WidgetSize } from '@oakestra/dashboard-sdk';
import { CardGrid, EmptyState, Page, SourceTag, Stack, StatGroup, WidgetFrame } from '@oakestra/ui';
import { LayoutDashboardIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Slot } from '../../../core/extensions/Slot';
import { useContributions } from '../../../core/extensions/use-contributions';

/** `card` unless the widget asks otherwise; the definition parser already dropped unknown sizes. */
function sizeOf(widget: Widget): WidgetSize {
  return widget.size ?? 'card';
}

const isSize = (size: WidgetSize) => (widget: Widget) => sizeOf(widget) === size;
const isStat = isSize('stat');
const isWide = isSize('wide');
const isCard = isSize('card');

// A widget may render nothing (a "needs attention" list with nothing to report), which leaves its
// wrapper empty. `[&>:empty]:hidden` drops such wrappers, and since the sections space their
// children with `gap` (which skips hidden items, unlike `space-y`) they leave no hole behind.
const HIDE_EMPTY = 'empty:hidden [&>:empty]:hidden';

// `stat` and `wide` widgets draw their own frame, so a crashed one has none. The error state has no
// frame of its own either (it also renders in cards and tab panels), so it gets it from here, with
// the padding of the frame it stands in for (StatCard, SectionCard).
const STAT_CRASH_FRAME =
  '[&>[data-slot=contribution-error]]:px-5 [&>[data-slot=contribution-error]]:py-4';
const WIDE_CRASH_FRAME =
  '[&>[data-slot=contribution-error]]:bg-card [&>[data-slot=contribution-error]]:rounded-lg [&>[data-slot=contribution-error]]:border [&>[data-slot=contribution-error]]:shadow-xs [&>[data-slot=contribution-error]]:p-5';

function frame(widget: Widget, source: SlotSource, content: ReactNode, className?: string) {
  return (
    <div
      data-testid="home-widget"
      data-widget-id={`${source.id}:${widget.id}`}
      data-size={sizeOf(widget)}
      className={className}
    >
      {content}
    </div>
  );
}

/**
 * The start page. Everything on it comes from `home.widgets`: the features
 * (linked packages and remote addons alike) contribute their summaries there, so a feature a
 * preset leaves out takes its tiles with it.
 */
export function OverviewPage() {
  // Only to decide whether to show the empty state; the slots below select their own share.
  const widgets = useContributions('home.widgets');

  return (
    <Page title="Overview">
      {widgets.length === 0 ? (
        <EmptyState
          data-testid="overview-empty"
          icon={<LayoutDashboardIcon />}
          title="Nothing to show yet"
          description="The features of this dashboard show their summaries here. None that you can see has one."
        />
      ) : null}

      <StatGroup
        role="group"
        aria-label="Summary"
        className={HIDE_EMPTY}
        data-testid="overview-summary"
      >
        {/* A grid wrapper so the tile (StatCard is h-full) fills its row like a direct child. */}
        <Slot
          point="home.widgets"
          filter={isStat}
          render={(widget, content, source) =>
            frame(widget, source, content, `grid ${STAT_CRASH_FRAME}`)
          }
        />
      </StatGroup>

      {/* Sections in their own right, so they keep the page's rhythm between them. */}
      <Stack gap="lg" className={HIDE_EMPTY} data-testid="home-sections">
        <Slot
          point="home.widgets"
          filter={isWide}
          render={(widget, content, source) => frame(widget, source, content, WIDE_CRASH_FRAME)}
        />
      </Stack>

      {/* No empty state of its own: a page without any widget has the one above. */}
      <CardGrid
        columns={3}
        role="region"
        aria-label="Widgets"
        className="empty:hidden"
        data-testid="home-widgets"
      >
        <Slot
          point="home.widgets"
          filter={isCard}
          render={(widget, content, source) => (
            <WidgetFrame
              title={widget.title}
              actions={
                source.remote ? (
                  <SourceTag name={source.displayName ?? source.id} version={source.version} />
                ) : undefined
              }
              data-testid="home-widget"
              data-widget-id={`${source.id}:${widget.id}`}
              data-size="card"
            >
              {content}
            </WidgetFrame>
          )}
        />
      </CardGrid>
    </Page>
  );
}
