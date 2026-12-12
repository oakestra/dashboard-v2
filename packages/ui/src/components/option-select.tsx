import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

// Radix Select cannot have an item with an empty value, so "none" travels as this inside the
// component and never reaches the caller.
const EMPTY = '__oakestra_empty__';

interface OptionSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface OptionSelectProps {
  options: readonly OptionSelectOption[];
  /** An empty string selects the `emptyOption`. */
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  /** Adds a first choice meaning "none", reported as an empty string. */
  emptyOption?: { label: string };
  id?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

function OptionSelect({
  options,
  value,
  onValueChange,
  placeholder,
  emptyOption,
  disabled,
  ...trigger
}: OptionSelectProps) {
  return (
    <Select
      disabled={disabled}
      value={value === '' ? (emptyOption ? EMPTY : '') : value}
      onValueChange={(next) => onValueChange(next === EMPTY ? '' : next)}
    >
      <SelectTrigger {...trigger}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {emptyOption ? <SelectItem value={EMPTY}>{emptyOption.label}</SelectItem> : null}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export { OptionSelect };
export type { OptionSelectOption, OptionSelectProps };
