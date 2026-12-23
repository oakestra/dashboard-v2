import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type * as React from 'react';
// By package name: this subpath is its own chunk, and a popover of a second copy would not count
// as a layer above the dialog it is opened from (Escape would close both).
import { Button, Popover, PopoverContent, PopoverTrigger, cn } from '@oakestra/ui';
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';

import { plural } from '../lib/format';
import type { Option } from '../lib/option';
import { Command, CommandInput, CommandItem, CommandList } from './command';

/** Finds the options for what was typed. `signal` aborts when the next search replaces this one. */
type LoadOptions<Value extends string = string> = (
  query: string,
  signal: AbortSignal,
) => Promise<readonly Option<Value>[]>;

/** Where the choices come from: a list that is searched here, or a search by the backend. */
type ComboboxSource<Value extends string = string> =
  | { options: readonly Option<Value>[]; loadOptions?: undefined }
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
  renderOption?: (option: Option<Value>) => React.ReactNode;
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

const matches = (option: Option, words: readonly string[]) => {
  const { label, description } = option;
  const text = `${label} ${typeof description === 'string' ? description : ''}`.toLowerCase();
  return words.every((word) => text.includes(word));
};

interface Loaded<Value extends string> {
  query: string;
  attempt: number;
  options: readonly Option<Value>[];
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
  onChoose: (option: Option<Value>) => void;
  label: string;
  searchPlaceholder: string;
  emptyText: React.ReactNode;
  renderOption: (option: Option<Value>) => React.ReactNode;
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
}: ComboboxListProps<Value>) {
  const prefix = useId();
  const [text, setText] = useState('');
  const query = text.trim();
  const { found, batch, pending, error, retry } = useFoundOptions(source, query);
  const shown = found.slice(0, MAX_SHOWN);

  const [marked, setMarked] = useState<{ key: string; batch: unknown } | null>(null);
  // Results of the previous search stay visible, but Enter must not pick one of them.
  const choices = pending ? [] : shown.filter((option) => !option.disabled);
  const active =
    choices.find((option) => marked?.batch === batch && keyOf(option.value) === marked.key) ??
    (query === '' ? choices.find((option) => option.value === value) : undefined) ??
    choices[0];
  const idOf = (option: Option<Value>) => `${prefix}-${shown.indexOf(option)}`;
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
      if (inner.top < outer.top) box.scrollTop -= outer.top - inner.top;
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
  ) : shown.length === 0 ? (
    emptyText
  ) : found.length > shown.length ? (
    <p className="text-xs">
      The first {shown.length} of {found.length}. Type to narrow them down.
    </p>
  ) : null;
  const listed = shown.length > 0 && !error;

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
            listed ? 'p-1' : 'hidden',
          )}
        >
          {listed
            ? shown.map((option) => (
                <CommandItem
                  key={option.value}
                  asChild
                  value={keyOf(option.value)}
                  disabled={pending || option.disabled}
                  onSelect={() => onChoose(option)}
                >
                  {/* cmdk uses aria-selected for the highlighted row; this is the chosen one. */}
                  <div id={idOf(option)} aria-checked={option.value === value}>
                    <div className="min-w-0 flex-1">{renderOption(option)}</div>
                    <CheckIcon
                      aria-hidden
                      className={cn('self-center', option.value !== value && 'invisible')}
                    />
                  </div>
                </CommandItem>
              ))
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

function defaultOption({ label, description }: Option) {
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
  disabled,
  className,
  onBlur,
  ref,
  'aria-labelledby': labelledBy,
  ...props
}: ComboboxProps<Value>) {
  const [open, setOpen] = useState(false);
  // A backend search does not return the chosen option again on the next opening.
  const [chosen, setChosen] = useState<Option<Value> | null>(null);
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
        />
      </PopoverContent>
    </Popover>
  );
}

export { Combobox };
export type { ComboboxProps, ComboboxSource, LoadOptions };
