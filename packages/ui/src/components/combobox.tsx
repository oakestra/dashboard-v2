import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type * as React from 'react';
// By package name: this subpath is its own chunk, and a popover of a second copy would not count
// as a layer above the dialog it is opened from (Escape would close both).
import { Button, Popover, PopoverContent, PopoverTrigger, cn } from '@oakestra/ui';
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';

import { plural } from '../lib/format';
import type { Option } from '../lib/option';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from './command';

interface ComboboxOption<Value extends string = string> extends Option<Value> {
  /** Heading the option is listed under. Groups keep the order in which they first appear. */
  group?: string;
  /** More words that find it, besides label, description and value. */
  keywords?: readonly string[];
}

/** Finds the options for what was typed. `signal` aborts when the next search replaces this one. */
type LoadOptions<Value extends string = string> = (
  query: string,
  signal: AbortSignal,
) => Promise<readonly ComboboxOption<Value>[]>;

/** Where the choices come from: a list that is searched here, or a search by the backend. */
type ComboboxSource<Value extends string = string> =
  | { options: readonly ComboboxOption<Value>[]; loadOptions?: undefined }
  | { loadOptions: LoadOptions<Value>; options?: undefined };

interface ComboboxBaseProps<Value extends string> {
  /** `null` shows the placeholder. A value without an option is kept and shown as it is. */
  value: Value | null;
  onValueChange: (value: Value) => void;
  /** Accessible name of the control and of its list. */
  label: string;
  /** The text for `value` while its option is not known, such as before the first search. */
  valueLabel?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  /** Shown when the search finds nothing. */
  emptyText?: React.ReactNode;
  /** Draws an option in the list. The default is its label with the description below. */
  renderOption?: (option: ComboboxOption<Value>) => React.ReactNode;
  /**
   * Offers the typed text as a value of its own. A function can refuse it: the string it returns
   * says why and is shown below the list.
   */
  allowCustom?: true | ((text: string) => string | undefined);
  disabled?: boolean;
  id?: string;
  className?: string;
  /** Called when the focus leaves the control for good, not when it moves into the list. */
  onBlur?: () => void;
  ref?: React.Ref<HTMLButtonElement>;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

type ComboboxProps<Value extends string = string> = ComboboxBaseProps<Value> &
  ComboboxSource<Value>;

const SEARCH_DELAY_MS = 250;
/** Keeps the list fast to redraw on every key. */
const MAX_SHOWN = 100;

const WORD_CHARACTER = /[\p{L}\p{N}]/u;

/** Whether `word` starts a word of `text`. */
function startsWord(text: string, word: string) {
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
    if (at === 0 || !WORD_CHARACTER.test(text[at - 1]!) || !WORD_CHARACTER.test(word[0]!)) {
      return true;
    }
  }
  return false;
}

const matches = (option: ComboboxOption, words: readonly string[]) => {
  const { label, description, keywords = [] } = option;
  const text = [label, typeof description === 'string' ? description : '', ...keywords]
    .join(' ')
    .toLowerCase();
  const value = option.value.toLowerCase();
  // A pasted id or address finds its option. Not from the middle of a word: two letters of a name
  // are in almost every generated id.
  return words.every((word) => text.includes(word) || startsWord(value, word));
};

/** The options by group, those without a heading under `''`. */
function byGroup<Value extends string>(options: readonly ComboboxOption<Value>[]) {
  const groups = new Map<string, ComboboxOption<Value>[]>();
  for (const option of options) {
    const heading = option.group ?? '';
    const members = groups.get(heading);
    if (members) members.push(option);
    else groups.set(heading, [option]);
  }
  return [...groups];
}

interface Loaded<Value extends string> {
  query: string;
  attempt: number;
  options: readonly ComboboxOption<Value>[];
  error?: unknown;
}

/** The options for `query`. While a search runs, those of the one before it, marked `pending`. */
function useFoundOptions<Value extends string>(
  { options, loadOptions }: ComboboxSource<Value>,
  query: string,
) {
  // Callers pass an inline function, and a new one per render must not search again.
  const load = useRef(loadOptions);
  useLayoutEffect(() => {
    load.current = loadOptions;
  });
  const remote = loadOptions !== undefined;
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<Value> | null>(null);

  useEffect(() => {
    if (!remote) return;
    const controller = new AbortController();
    const search = async () => {
      let result: Loaded<Value>;
      try {
        const found = await load.current?.(query, controller.signal);
        result = { query, attempt, options: found ?? [] };
      } catch (error) {
        result = { query, attempt, options: [], error: error ?? new Error('Unknown error') };
      }
      if (!controller.signal.aborted) setLoaded(result);
    };
    const timer = setTimeout(() => void search(), query === '' ? 0 : SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [remote, query, attempt]);

  if (options) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return {
      found: words.length ? options.filter((option) => matches(option, words)) : options,
      batch: query,
      pending: false,
      error: undefined,
      retry: () => undefined,
    };
  }
  const pending = loaded?.query !== query || loaded.attempt !== attempt;
  return {
    found: loaded?.options ?? [],
    /** Changes with every new list, so a highlight set on an old one can be told apart. */
    batch: loaded,
    pending,
    error: pending ? undefined : loaded.error,
    retry: () => setAttempt((current) => current + 1),
  };
}

// cmdk trims its values and takes an empty one for "none", and an option may have an empty value.
const keyOf = (value: string) => `option:${encodeURIComponent(value)}`;

interface ComboboxListProps<Value extends string> {
  source: ComboboxSource<Value>;
  value: Value | null;
  onChoose: (option: ComboboxOption<Value>) => void;
  label: string;
  searchPlaceholder: string;
  emptyText: React.ReactNode;
  renderOption: (option: ComboboxOption<Value>) => React.ReactNode;
  allowCustom: ComboboxBaseProps<Value>['allowCustom'];
}

/** The search box and its list. Mounted while open, so every opening starts from scratch. */
function ComboboxList<Value extends string>({
  source,
  value,
  onChoose,
  label,
  searchPlaceholder,
  emptyText,
  renderOption,
  allowCustom,
}: ComboboxListProps<Value>) {
  const prefix = useId();
  const [text, setText] = useState('');
  const query = text.trim();
  const { found, batch, pending, error, retry } = useFoundOptions(source, query);
  // Cut after grouping, so that the order here is the one on screen.
  const groups = byGroup(
    byGroup(found)
      .flatMap(([, members]) => members)
      .slice(0, MAX_SHOWN),
  );
  const shown = groups.flatMap(([, members]) => members);

  // The text of an option means that option.
  const isNew =
    query !== '' && !found.some(({ value, label }) => value === query || label === query);
  const refusal = isNew && typeof allowCustom === 'function' ? allowCustom(query) : undefined;
  const custom: ComboboxOption<Value> | undefined =
    allowCustom && isNew && refusal === undefined
      ? { value: query as Value, label: query }
      : undefined;

  const [marked, setMarked] = useState<{ key: string; batch: unknown } | null>(null);
  // Results of the previous search stay visible, but Enter must not pick one of them.
  const choices = pending
    ? []
    : [...(error ? [] : shown.filter((option) => !option.disabled)), ...(custom ? [custom] : [])];
  const active =
    choices.find((option) => marked?.batch === batch && keyOf(option.value) === marked.key) ??
    (query === '' ? choices.find((option) => option.value === value) : undefined) ??
    choices[0];
  const idOf = (option: ComboboxOption<Value>) =>
    `${prefix}-${option === custom ? 'custom' : shown.indexOf(option)}`;
  const activeId = active && idOf(active);

  // cmdk scrolls too, but with a controlled value it does so one step late. Only the list may
  // scroll: the popover is not in its place yet when this first runs. A row under the pointer
  // stays where it is.
  const list = useRef<HTMLDivElement>(null);
  const pointed = useRef(false);
  useLayoutEffect(() => {
    const box = list.current;
    const row = activeId ? document.getElementById(activeId) : null;
    if (!box || !row) return;
    const reveal = () => {
      if (pointed.current) return;
      const outer = box.getBoundingClientRect();
      const inner = row.getBoundingClientRect();
      // The first option of a group brings its heading along.
      const group = row.closest('[data-slot=command-group]');
      const start = group?.querySelector('[role=option]') === row ? group : row;
      const { top } = start.getBoundingClientRect();
      if (top < outer.top) box.scrollTop -= outer.top - top;
      else if (inner.bottom > outer.bottom) box.scrollTop += inner.bottom - outer.bottom;
    };
    reveal();
    // Once the popover has its place, the list shrinks to the room that is left there.
    const observer = new ResizeObserver(reveal);
    observer.observe(box);
    return () => observer.disconnect();
  }, [activeId]);

  const note = error ? (
    <>
      <p className="text-foreground">Could not load the options</p>
      {error instanceof Error && error.message ? <p className="text-xs">{error.message}</p> : null}
    </>
  ) : pending ? (
    shown.length === 0 && 'Loading...'
  ) : refusal ? (
    <p className={cn(shown.length > 0 && 'text-xs')}>{refusal}</p>
  ) : shown.length === 0 ? (
    !custom && emptyText
  ) : found.length > shown.length ? (
    <p className="text-xs">
      The first {shown.length} of {found.length}. Type to narrow them down.
    </p>
  ) : null;
  const listed = shown.length > 0 && !error;

  const row = (option: ComboboxOption<Value>, content: React.ReactNode) => (
    <CommandItem
      key={option.value}
      asChild
      value={keyOf(option.value)}
      disabled={pending || option.disabled}
      onSelect={() => onChoose(option)}
    >
      {/* cmdk uses aria-selected for the highlighted row; this is the chosen one. */}
      <div id={idOf(option)} aria-checked={option.value === value}>
        <div className="min-w-0 flex-1">{content}</div>
        <CheckIcon
          aria-hidden
          className={cn('self-center', option.value !== value && 'invisible')}
        />
      </div>
    </CommandItem>
  );

  return (
    <>
      <Command
        shouldFilter={false}
        vimBindings={false}
        label={`Search ${label}`}
        value={active ? keyOf(active.value) : ''}
        onValueChange={(key) => setMarked({ key, batch })}
        onKeyDownCapture={() => (pointed.current = false)}
        onPointerMoveCapture={() => (pointed.current = true)}
        className="h-auto"
      >
        {/* As a child, because cmdk's own aria-activedescendant lags one step behind when its
            value is controlled. */}
        <CommandInput asChild value={text} onValueChange={setText}>
          <input placeholder={searchPlaceholder} aria-activedescendant={activeId} />
        </CommandInput>
        <CommandList
          ref={list}
          label={label}
          aria-busy={pending}
          className={cn(
            'max-h-[min(18rem,calc(var(--radix-popover-content-available-height)-6rem))]',
            listed || custom ? 'p-1' : 'hidden',
          )}
        >
          {listed
            ? groups.map(([heading, members]) => {
                const rows = members.map((option) => row(option, renderOption(option)));
                return heading ? (
                  <CommandGroup key={heading} heading={heading} className="p-0 not-first:pt-1">
                    {rows}
                  </CommandGroup>
                ) : (
                  <Fragment key="">{rows}</Fragment>
                );
              })
            : null}
          {custom
            ? row(
                custom,
                <div className="wrap-anywhere">
                  Use <span className="font-medium">{query}</span>
                </div>,
              )
            : null}
        </CommandList>
      </Command>
      {/* Beside the Command, which keeps Enter from reaching a button inside it. */}
      <div role="status" className="text-center text-sm text-muted-foreground">
        {note ? (
          <div className="p-3">{note}</div>
        ) : pending ? null : (
          <span className="sr-only">{plural(found.length, 'option')}</span>
        )}
      </div>
      {error ? (
        <div className="flex justify-center pb-3">
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : null}
    </>
  );
}

function defaultOption({ label, description }: ComboboxOption) {
  return (
    <>
      <div className="wrap-anywhere">{label}</div>
      {description ? <div className="text-xs text-muted-foreground">{description}</div> : null}
    </>
  );
}

/**
 * Picks one of many: a button that opens a searchable list. For a handful of choices
 * `OptionSelect` is less work for the user. "None" is an option with an empty value.
 */
function Combobox<Value extends string = string>({
  options,
  loadOptions,
  value,
  onValueChange,
  label,
  valueLabel,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search',
  emptyText = 'No matches',
  renderOption = defaultOption,
  allowCustom,
  disabled,
  className,
  onBlur,
  ref,
  'aria-labelledby': labelledBy,
  ...props
}: ComboboxProps<Value>) {
  const [open, setOpen] = useState(false);
  // A backend search does not return the chosen option again on the next opening.
  const [chosen, setChosen] = useState<ComboboxOption<Value> | null>(null);
  const known =
    options?.find((option) => option.value === value) ?? (chosen?.value === value ? chosen : null);
  const shownValue = known?.label ?? (value ? (valueLabel ?? value) : null);
  const source: ComboboxSource<Value> = options ? { options } : { loadOptions };

  return (
    // Modal like a Select: a dialog locks scrolling for everything outside of it, and the list,
    // which is rendered into the body, would not scroll with the wheel.
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        {...props}
        ref={ref}
        type="button"
        role="combobox"
        data-slot="combobox-trigger"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        disabled={disabled}
        data-placeholder={shownValue === null ? '' : undefined}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          setOpen(true);
        }}
        onBlur={() => {
          if (!open) onBlur?.();
        }}
        className={cn(
          'flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-card px-3 py-2 text-left text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive data-[placeholder]:text-muted-foreground dark:bg-input/30 dark:hover:bg-input/50',
          className,
        )}
      >
        <span className="truncate">{shownValue ?? placeholder}</span>
        <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        collisionPadding={8}
        className="w-(--radix-popover-trigger-width) min-w-56 overflow-hidden p-0"
      >
        <ComboboxList
          source={source}
          value={value}
          onChoose={(option) => {
            setChosen(option);
            setOpen(false);
            if (option.value !== value) onValueChange(option.value);
          }}
          label={label}
          searchPlaceholder={searchPlaceholder}
          emptyText={emptyText}
          renderOption={renderOption}
          allowCustom={allowCustom}
        />
      </PopoverContent>
    </Popover>
  );
}

export { Combobox };
export type { ComboboxOption, ComboboxProps, ComboboxSource, LoadOptions };
