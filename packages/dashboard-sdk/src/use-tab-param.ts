import { useSearchParam } from './use-search-param';

/**
 * The active tab of a page, kept in the URL so a reload, a shared link and the back button all
 * land on it. `tabs` are the ids of the tabs that exist right now, the first being the default
 * (it leaves the URL clean). An id in the URL that is not among them, such as a tab an addon
 * contributed and that has since been removed, falls back to the default instead of showing an
 * empty panel.
 *
 * ```tsx
 * const [tab, setTab] = useTabParam(['overview', 'activity', 'settings']);
 * <Tabs value={tab} onValueChange={setTab}>...</Tabs>
 * ```
 */
export function useTabParam<T extends string>(
  tabs: readonly T[],
  options: { param?: string } = {},
): [tab: T, setTab: (tab: string) => void] {
  const fallback = tabs[0] ?? ('' as T);
  const [value, setValue] = useSearchParam(options.param ?? 'tab', fallback);
  const active = (tabs as readonly string[]).includes(value) ? (value as T) : fallback;
  return [active, setValue];
}
