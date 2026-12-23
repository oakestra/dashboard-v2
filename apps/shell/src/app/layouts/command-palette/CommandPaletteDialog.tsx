import {
  AddonContext,
  describeError,
  useHostContext,
  type CurrentUser,
} from '@oakestra/dashboard-sdk';
import { ErrorBoundary } from '@oakestra/dashboard-sdk/host';
import { Kbd, SourceTag, StatusDot, useDebouncedValue } from '@oakestra/ui';
import {
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@oakestra/ui/command';
import { useQueryClient } from '@tanstack/react-query';
import { ExternalLinkIcon } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';

import { useAddonSettingsLinks } from '../../../core/addons/addon-settings';
import { useContributions } from '../../../core/extensions/use-contributions';
import { useTheme } from '../../../core/theme/theme-context';
import { useLogout } from '../use-logout';
import { useNav } from '../use-nav';
import { commandContextFor, type CommandHost } from './context';
import {
  accountEntries,
  actionEntries,
  goToEntries,
  isRemote,
  settingsEntries,
  type PaletteEntry,
} from './entries';
import { filterAndRank } from './match';
import { SEARCH_DEBOUNCE_MS, useSourceSearch, type SourceSearch } from './use-source-search';

function EntryIcon({ entry }: { entry: PaletteEntry }) {
  const { icon: Icon, tone, source } = entry;
  // A result in an abnormal state shows that instead of its icon, it is what the user looks for.
  if (tone) {
    return (
      <span className="flex size-4 items-center justify-center">
        <StatusDot tone={tone} className="size-2.5" />
      </span>
    );
  }
  if (!Icon) {
    return (
      <span aria-hidden className="flex size-4 items-center justify-center">
        <span className="bg-muted-foreground h-0.5 w-2.5 rounded-full" />
      </span>
    );
  }
  return (
    // An addon icon that throws must not take the palette down with it, and it may read the addon
    // context like everything else an addon renders.
    <ErrorBoundary fallback={() => <span className="size-4" />}>
      <AddonContext.Provider value={source?.kind === 'addon' ? source.addon : null}>
        <Icon className="text-muted-foreground size-4 shrink-0" />
      </AddonContext.Provider>
    </ErrorBoundary>
  );
}

const ENTER_HINTS: Record<PaletteEntry['target']['kind'], string> = {
  path: 'Enter opens',
  external: 'Enter opens a new tab',
  run: 'Enter runs',
  shell: 'Enter runs',
};

function EntryRow({
  entry,
  disabled,
  onSelect,
}: {
  entry: PaletteEntry;
  disabled?: boolean;
  onSelect: (entry: PaletteEntry) => void;
}) {
  const { source } = entry;
  return (
    <CommandItem
      value={entry.value}
      disabled={disabled}
      onSelect={() => onSelect(entry)}
      className="group min-h-10 gap-2.5"
    >
      <EntryIcon entry={entry} />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{entry.label}</span>
        {entry.description ? (
          <span className="text-muted-foreground block truncate text-xs">{entry.description}</span>
        ) : null}
      </span>
      {entry.target.kind === 'external' ? (
        <ExternalLinkIcon aria-hidden className="text-muted-foreground size-3" />
      ) : null}
      <span
        aria-hidden
        className="text-muted-foreground hidden shrink-0 text-xs md:group-data-[selected=true]:inline"
      >
        {ENTER_HINTS[entry.target.kind]}
      </span>
      {isRemote(source) ? (
        <SourceTag name={source.displayName ?? source.id} version={source.version} />
      ) : null}
    </CommandItem>
  );
}

function EntryGroup({
  heading,
  entries,
  disabled,
  onSelect,
}: {
  heading: string;
  entries: readonly PaletteEntry[];
  disabled?: boolean;
  onSelect: (entry: PaletteEntry) => void;
}) {
  if (entries.length === 0) return null;
  return (
    <CommandGroup heading={heading}>
      {entries.map((entry) => (
        <EntryRow key={entry.value} entry={entry} disabled={disabled} onSelect={onSelect} />
      ))}
    </CommandGroup>
  );
}

const MOVE_KEYS: ReadonlySet<string> = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End']);

/**
 * The selected row, given the enabled rows in display order. That is the top one, even if it
 * arrived late, until the user moves to another row, which then stays selected while it is listed.
 * cmdk alone would keep the row that arrived first and let slower groups fill in above it.
 */
function useSelection(
  rows: readonly PaletteEntry[],
  list: RefObject<HTMLElement | null>,
  input: RefObject<HTMLElement | null>,
) {
  const [picked, setPicked] = useState<string | null>(null);
  const moving = useRef(false);
  const pointer = useRef<{ x: number; y: number } | null>(null);

  const isPicked = rows.some((row) => row.value === picked);
  const selected = (isPicked ? picked : rows[0]?.value) ?? '';

  // cmdk derives this from its own moves only, not from a changed `value`.
  useLayoutEffect(() => {
    const row = findRow(list.current, selected);
    if (row) input.current?.setAttribute('aria-activedescendant', row.id);
  });

  const order = rows.map((row) => row.value).join('\n');
  const latest = useRef({ isPicked, selected });
  useLayoutEffect(() => {
    latest.current = { isPicked, selected };
  });
  // Only when the rows changed: a move by keyboard scrolls by itself, one by pointer must not.
  useLayoutEffect(() => {
    if (!list.current) return;
    if (latest.current.isPicked) {
      findRow(list.current, latest.current.selected)?.scrollIntoView({ block: 'nearest' });
    } else scrollToStart(list.current);
  }, [order, list]);

  return {
    selected,
    reset: () => setPicked(null),
    /** Lets cmdk move the selection for this key press. */
    onMoveKey: () => {
      moving.current = true;
      queueMicrotask(() => {
        moving.current = false;
      });
    },
    // cmdk also reports the rows it selects by itself, when one mounts or the query changes.
    onValueChange: (value: string) => {
      if (moving.current) setPicked(value);
    },
    /** The browser also sends these when a row appears below a pointer that rests. */
    onPointerMove: (event: PointerEvent) => {
      const last = pointer.current;
      pointer.current = { x: event.clientX, y: event.clientY };
      if (!last || (last.x === event.clientX && last.y === event.clientY)) return;
      const row = (event.target as Element).closest('[cmdk-item]:not([aria-disabled=true])');
      const value = row?.getAttribute('data-value');
      if (value) setPicked(value);
    },
  };
}

function scrollToStart(element: HTMLElement) {
  element.scrollTop = 0;
}

function findRow(list: HTMLElement | null, value: string): HTMLElement | undefined {
  return [...(list?.querySelectorAll<HTMLElement>('[cmdk-item]') ?? [])].find(
    (row) => row.dataset.value === value,
  );
}

/**
 * What an Enter pressed before the results were there opens: the first result in the order of the
 * sources. `undefined` while a source that comes before it is still searching, null for nothing.
 */
function firstResult(searches: readonly SourceSearch[]): PaletteEntry | null | undefined {
  for (const search of searches) {
    if (search.searching) return undefined;
    if (search.entries[0]) return search.entries[0];
  }
  return null;
}

/**
 * The dialog itself. It only exists while open, so every open starts with an empty query and no
 * reset is needed.
 */
export function CommandPaletteDialog({
  user,
  onClose,
}: {
  user: CurrentUser;
  onClose: () => void;
}) {
  const hostContext = useHostContext();
  const queryClient = useQueryClient();
  const routerNavigate = useNavigate();
  const host: CommandHost = {
    host: hostContext,
    user,
    queryClient,
    navigate: (path) => void routerNavigate(path),
  };

  const [input, setInput] = useState('');
  const typed = input.trim();
  // Enter was pressed for this query before there was a row to open.
  const [submitted, setSubmitted] = useState<string | null>(null);
  const debounced = useDebouncedValue(typed, SEARCH_DEBOUNCE_MS);
  const settled = submitted === typed ? typed : debounced;

  const nav = useNav();
  const actions = useContributions('command.actions');
  const settingsLinks = useAddonSettingsLinks();
  const searches = useSourceSearch(useContributions('command.sources'), typed, settled, host);

  const goTo = useMemo(
    () => filterAndRank(goToEntries(nav.entries, nav.externalLinks), typed),
    [nav.entries, nav.externalLinks, typed],
  );
  const matchingActions = useMemo(
    () => filterAndRank([...actionEntries(actions), ...settingsEntries(settingsLinks)], typed),
    [actions, settingsLinks, typed],
  );
  const theme = useTheme();
  const logout = useLogout();
  const account = filterAndRank(
    accountEntries({
      theme: theme.preference,
      setTheme: (preference) => theme.setPreference(preference),
      logout,
    }),
    typed,
  );
  const localActions = matchingActions.filter((entry) => !isRemote(entry.source));
  const addonActions = matchingActions.filter((entry) => isRemote(entry.source));

  // Without a query, actions come first: the sidebar already lists the pages, and here they would
  // push every action below the fold.
  const actionGroups = [
    { heading: 'Actions', entries: localActions },
    { heading: 'From addons', entries: addonActions },
  ];
  const goToGroup = { heading: 'Go to', entries: goTo };
  const localGroups = [
    ...(typed ? [goToGroup, ...actionGroups] : [...actionGroups, goToGroup]),
    { heading: 'Account', entries: account },
  ];
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const enabledRows = [
    ...localGroups.flatMap((group) => group.entries),
    ...searches.flatMap((search) => (search.stale ? [] : search.entries)),
  ];
  const { selected, reset, onMoveKey, onValueChange, onPointerMove } = useSelection(
    enabledRows,
    listRef,
    inputRef,
  );

  const select = async ({ target, source, label }: PaletteEntry) => {
    // Synchronously, for commands that open something themselves or ask a question right away.
    flushSync(onClose);
    if (target.kind === 'external') {
      window.open(target.href, '_blank', 'noopener,noreferrer');
      return;
    }
    // Not covered by any error boundary: this runs in an event handler, and after the dialog closed.
    try {
      if (target.kind === 'shell') {
        await target.run();
        return;
      }
      if (!source) return;
      const context = commandContextFor(host, source);
      if (target.kind === 'run') await target.run(context);
      else context.navigate(target.path);
    } catch (error) {
      console.error(`[commands] "${label}" failed`, error);
      hostContext.notify.error(`${label} failed`, { description: describeError(error) });
    }
  };
  const onSelect = (entry: PaletteEntry) => void select(entry);

  useEffect(() => {
    if (submitted === null) return;
    const entry = firstResult(searches);
    if (entry === undefined) return;
    // Not in the effect itself: `select` flushes the closing dialog.
    const timer = setTimeout(() => {
      setSubmitted(null);
      if (entry) void select(entry);
    });
    return () => clearTimeout(timer);
  });

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (MOVE_KEYS.has(event.key)) {
      setSubmitted(null);
      onMoveKey();
    } else if (event.key === 'Enter' && !selected && searching.length > 0) {
      setSubmitted(typed);
    }
  };

  const searching = searches.filter((search) => search.searching);
  const failed = searches.filter((search) => search.failed);
  const nothingFound =
    typed !== '' &&
    searching.length === 0 &&
    localGroups.every((group) => group.entries.length === 0) &&
    searches.every((search) => search.entries.length === 0);

  return (
    <CommandDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Find or run anything"
      description="Search pages, actions and what the dashboard manages. Press Enter to open the selected entry."
      showCloseButton={false}
      className="top-4 max-h-[calc(100dvh-2rem)] translate-y-0 gap-0 sm:top-[12dvh] sm:max-w-2xl"
      commandProps={{
        label: 'Find or run anything',
        shouldFilter: false,
        // On by default, and it makes Ctrl+K "move up", the same key that closes the palette.
        vimBindings: false,
        loop: true,
        value: selected,
        onValueChange,
        disablePointerSelection: true,
        onKeyDown,
        // CommandDialog's defaults are sized for one-line rows of a larger list.
        className: '[&_[cmdk-item]]:py-1.5 [&_[cmdk-item]_svg]:h-4 [&_[cmdk-item]_svg]:w-4',
      }}
    >
      <CommandInput
        ref={inputRef}
        placeholder="Find or run anything"
        value={input}
        onValueChange={(value) => {
          setInput(value);
          setSubmitted(null);
          reset();
        }}
        className="text-base"
      />
      <CommandList
        ref={listRef}
        onPointerMove={onPointerMove}
        className="max-h-[min(26rem,calc(100dvh-10rem))]"
      >
        {localGroups.map((group) => (
          <EntryGroup key={group.heading} {...group} onSelect={onSelect} />
        ))}
        {/* Below everything that is known at once, so most results arrive below the selection. */}
        {searches.map((search) => (
          <EntryGroup
            key={search.key}
            heading={search.label}
            entries={search.entries}
            disabled={search.stale}
            onSelect={onSelect}
          />
        ))}
      </CommandList>
      {/* Not inside the list: a listbox may only hold options. */}
      <div role="status" className="text-muted-foreground text-sm empty:hidden">
        {nothingFound ? <p className="px-4 py-6 text-center">Nothing found for "{typed}"</p> : null}
        {searching.length > 0 ? <p className="border-t px-4 py-1.5 text-xs">Searching...</p> : null}
        {failed.map((search) => (
          <p key={search.key} className="border-t px-4 py-1.5 text-xs">
            {search.label} could not be searched
          </p>
        ))}
      </div>
      <div className="text-muted-foreground hidden items-center gap-4 border-t px-4 py-2 text-xs sm:flex">
        <span className="flex items-center gap-1.5">
          <Kbd>
            <span aria-hidden>↑</span>
            <span className="sr-only">Up arrow</span>
          </Kbd>
          <Kbd>
            <span aria-hidden>↓</span>
            <span className="sr-only">Down arrow</span>
          </Kbd>
          to move
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Enter</Kbd>
          to open
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Esc</Kbd>
          to close
        </span>
      </div>
    </CommandDialog>
  );
}
