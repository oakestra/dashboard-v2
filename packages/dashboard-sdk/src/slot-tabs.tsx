import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type ComponentType,
  type ReactNode,
} from 'react';
import { useSearchParams } from 'react-router';

import { ContributionHostContext, type ContributionEntry } from './context';
import { useContributionSnapshot, useEntries } from './contributions';
import type { SlotContext, TabPointId } from './extension-points';

/** One of the page's own tabs. */
export interface SlotTabsItem {
  /** The tab's value in the URL. The first tab is the default and keeps the URL clean. */
  id: string;
  label: ReactNode;
  content: ReactNode;
}

/**
 * The tab components `SlotTabs` draws with. The SDK has no components of its own, so the page
 * passes them; in the dashboard that is always the same object from `@oakestra/ui`:
 *
 * ```ts
 * import { SourceTag, Tabs, TabsContent, TabsList, TabsTrigger } from '@oakestra/ui';
 * const TAB_COMPONENTS = { Tabs, TabsList, TabsTrigger, TabsContent, SourceTag };
 * ```
 */
export interface SlotTabsComponents {
  Tabs: ComponentType<{
    value: string;
    onValueChange: (value: string) => void;
    children?: ReactNode;
  }>;
  TabsList: ComponentType<{ children?: ReactNode }>;
  TabsTrigger: ComponentType<{ value: string; children?: ReactNode }>;
  TabsContent: ComponentType<{ value: string; className?: string; children?: ReactNode }>;
  /** Marks the trigger of a tab from an addon loaded at runtime. */
  SourceTag: ComponentType<{ name?: string; version?: string }>;
}

export interface SlotTabsProps<P extends TabPointId> {
  point: P;
  /** Passed to every contributed tab. Memoize it: a new object re-selects the contributions. */
  context: SlotContext<P>;
  /** The page's own tabs, shown before the contributed ones. */
  tabs: readonly SlotTabsItem[];
  components: SlotTabsComponents;
  /** The search param holding the active tab. Defaults to `tab`. */
  param?: string;
  /**
   * Search params that only mean something on one tab (a selection, say). Choosing another tab
   * removes them.
   */
  tabParams?: readonly string[];
  /** Class of every tab panel, the contributed ones included. */
  panelClassName?: string;
}

const NO_PARAMS: readonly string[] = [];

/** A contributed tab's value: stable across reloads, so a link to it keeps working. */
const contributedTabValue = (entry: ContributionEntry) => `${entry.source.id}:${entry.item.id}`;

/**
 * The tabs of a page that addons can add to: the page's own `tabs`, then the tabs contributed to
 * `point`, each panel in its own error boundary and the trigger of a runtime-loaded addon marked
 * with its `SourceTag`. The tab list only shows when there is more than one tab in all.
 *
 * The active tab lives in the `param` search param. A URL naming a tab that does not exist shows
 * the first tab. While addons are still loading the URL is left alone, so a link to an addon's
 * tab still opens it once the addon arrives; after that, a tab that never came (or has been
 * removed) is taken out of the URL.
 *
 * Outside a shell (a unit test without a host) only the page's own tabs are shown.
 *
 * ```tsx
 * <SlotTabs
 *   point="application.detail.tabs"
 *   context={tabContext}
 *   components={TAB_COMPONENTS}
 *   tabs={[
 *     { id: 'services', label: 'Services', content: <Services /> },
 *     { id: 'topology', label: 'Topology', content: <Topology /> },
 *   ]}
 * />
 * ```
 */
export function SlotTabs<P extends TabPointId>({
  point,
  context,
  tabs,
  components,
  param = 'tab',
  tabParams = NO_PARAMS,
  panelClassName,
}: SlotTabsProps<P>) {
  const { Tabs, TabsList, TabsTrigger, TabsContent, SourceTag } = components;
  const host = useContext(ContributionHostContext);
  const snapshot = useContributionSnapshot();
  const entries = useEntries(snapshot, point, context);
  const contributed = entries.map((entry) => ({ entry, value: contributedTabValue(entry) }));

  const [params, setParams] = useSearchParams();
  const fallback = tabs[0]?.id ?? contributed[0]?.value ?? '';
  const requested = params.get(param);
  const exists =
    requested !== null &&
    (tabs.some((tab) => tab.id === requested) ||
      contributed.some((tab) => tab.value === requested));
  const active = exists ? requested : fallback;

  // react-router hands out a new setter with every URL change; the effect and the tab list
  // should not re-run or re-render for that.
  const latestSetParams = useRef(setParams);
  useLayoutEffect(() => {
    latestSetParams.current = setParams;
  });
  const writeTab = useCallback(
    (value: string | null) =>
      latestSetParams.current(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value === null) next.delete(param);
          else next.set(param, value);
          for (const key of tabParams) next.delete(key);
          return next;
        },
        { replace: true },
      ),
    [param, tabParams],
  );
  const selectTab = (value: string) => writeTab(value === fallback ? null : value);

  const gone = requested !== null && !exists && !snapshot.loading;
  useEffect(() => {
    if (gone) writeTab(null);
  }, [gone, writeTab]);

  const panel = (value: string, content: ReactNode) => (
    <TabsContent key={value} value={value} className={panelClassName}>
      {content}
    </TabsContent>
  );
  const contributedContent = (entry: ContributionEntry<P>) =>
    host ? <host.Contribution entry={entry} context={context} /> : null;

  if (tabs.length + contributed.length <= 1) {
    const only = tabs[0];
    if (only) return <>{only.content}</>;
    const [single] = contributed;
    return single ? contributedContent(single.entry) : null;
  }

  return (
    <Tabs value={active} onValueChange={selectTab}>
      <TabsList>
        {tabs.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id}>
            {tab.label}
          </TabsTrigger>
        ))}
        {contributed.map(({ entry, value }) => (
          <TabsTrigger key={entry.key} value={value}>
            {entry.item.label}
            {entry.source.remote ? (
              <SourceTag
                name={entry.source.displayName ?? entry.source.id}
                version={entry.source.version}
              />
            ) : null}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => panel(tab.id, tab.content))}
      {contributed.map(({ entry, value }) => panel(value, contributedContent(entry)))}
    </Tabs>
  );
}
