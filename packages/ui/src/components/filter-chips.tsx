import { focusRingClassName } from '../lib/recipes';
import { cn } from '../lib/utils';

interface FilterChipOption {
  value: string;
  label: string;
  count?: number;
}

interface FilterChipsProps {
  options: readonly FilterChipOption[];
  /** `null` selects "All". */
  value: string | null;
  onValueChange: (value: string | null) => void;
  allLabel?: string;
  /** Accessible name of the group. */
  label: string;
  className?: string;
}

function FilterChips({
  options,
  value,
  onValueChange,
  allLabel = 'All',
  label,
  className,
}: FilterChipsProps) {
  const chips: readonly (FilterChipOption & { selected: boolean; next: string | null })[] = [
    { value: '', label: allLabel, selected: value === null, next: null },
    ...options.map((option) => ({
      ...option,
      selected: option.value === value,
      next: option.value,
    })),
  ];
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-1.5', className)}>
      {chips.map((chip) => (
        <button
          key={chip.next ?? '__all__'}
          type="button"
          aria-pressed={chip.selected}
          // Re-choosing the active chip must not clear it: "All" is the only way back.
          onClick={() => {
            if (!chip.selected) onValueChange(chip.next);
          }}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors',
            focusRingClassName,
            chip.selected
              ? 'bg-accent text-accent-foreground border-foreground/30'
              : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground bg-transparent',
          )}
        >
          {chip.label}
          {chip.count === undefined ? null : (
            <span className="text-muted-foreground tabular-nums"> {chip.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export { FilterChips };
export type { FilterChipOption, FilterChipsProps };
