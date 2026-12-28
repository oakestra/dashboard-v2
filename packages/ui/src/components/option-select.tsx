import type * as React from 'react';

import type { Option } from '../lib/option';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

// Radix Select cannot have an item with an empty value, so "none" travels as this inside the
// component and never reaches the caller.
const EMPTY = '__oakestra_empty__';

type EmptyOption = { label: string } | undefined;

interface OptionSelectProps<Value extends string = string, Empty extends EmptyOption = undefined> {
  options: readonly Option<Value>[];
  /** An empty string selects the `emptyOption`, or shows the placeholder without one. */
  value: Value | '';
  placeholder?: string;
  id?: string;
  /** Submits the value with a plain HTML form. */
  name?: string;
  disabled?: boolean;
  className?: string;
  onBlur?: React.FocusEventHandler<HTMLButtonElement>;
  ref?: React.Ref<HTMLButtonElement>;
  /** The accessible name, for a select without a visible label. */
  label?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  /** Adds a first choice meaning "none", reported as an empty string. */
  emptyOption?: Empty;
  // Not a union of two prop shapes: an inline handler would get no parameter type from it.
  onValueChange: (value: Empty extends undefined ? Value : Value | '') => void;
}

function OptionSelect<Value extends string = string, Empty extends EmptyOption = undefined>({
  options,
  value,
  onValueChange,
  placeholder,
  emptyOption,
  name,
  disabled,
  label,
  ...trigger
}: OptionSelectProps<Value, Empty>) {
  return (
    <Select
      name={name}
      disabled={disabled}
      value={value === '' ? (emptyOption ? EMPTY : '') : value}
      // '' is only on offer with `emptyOption`, whose handler takes it.
      onValueChange={(next) =>
        onValueChange((next === EMPTY ? '' : next) as Parameters<typeof onValueChange>[0])
      }
    >
      <SelectTrigger aria-label={label} {...trigger}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {emptyOption ? <SelectItem value={EMPTY}>{emptyOption.label}</SelectItem> : null}
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            description={option.description}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export { OptionSelect };
export type { OptionSelectProps };
