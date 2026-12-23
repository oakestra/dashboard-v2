import { useId } from 'react';
import type * as React from 'react';

import type { Option } from '../lib/option';
import { cn } from '../lib/utils';
import { Checkbox } from './checkbox';
import { FieldLegend, FieldSet } from './field';
import { Label } from './label';

export interface CheckboxGroupProps<Value extends string = string> extends Omit<
  React.ComponentProps<'fieldset'>,
  'children' | 'defaultValue' | 'onChange' | 'ref'
> {
  /** Names the group. Leave it out when a label elsewhere does, through `aria-labelledby`. */
  legend?: string;
  options: readonly Option<Value>[];
  value: readonly Value[];
  onValueChange: (value: Value[]) => void;
  /** `horizontal` puts short options side by side and wraps them. */
  orientation?: 'vertical' | 'horizontal';
  /** The first checkbox, for focusing the group. */
  ref?: React.Ref<HTMLButtonElement>;
}

/**
 * Multi-select as a list of labelled checkboxes with an optional description each. A value without
 * an option (from an import, or newer than this list) has no checkbox but stays in the selection.
 */
export function CheckboxGroup<Value extends string = string>({
  legend,
  options,
  value,
  onValueChange,
  orientation = 'vertical',
  disabled,
  ref,
  className,
  'aria-invalid': invalid,
  ...props
}: CheckboxGroupProps<Value>) {
  const prefix = useId();
  const known = options.map((option) => option.value);
  const toggle = (changed: Value, checked: boolean) =>
    onValueChange([
      // The options' order, so equal selections compare equal in request bodies.
      ...known.filter((candidate) => (candidate === changed ? checked : value.includes(candidate))),
      ...value.filter((candidate) => !known.includes(candidate)),
    ]);

  return (
    // A fieldset, not a Field: an invalid Field would turn every checkbox label red.
    <FieldSet className={cn('min-w-0 gap-0', className)} {...props}>
      {legend ? <FieldLegend variant="label">{legend}</FieldLegend> : null}
      <div
        className={cn(
          orientation === 'horizontal' ? 'flex flex-wrap gap-x-6 gap-y-2' : 'grid gap-3',
        )}
      >
        {options.map((option, index) => {
          const id = `${prefix}-${index}`;
          return (
            <div key={option.value} className="flex items-start gap-2">
              <Checkbox
                id={id}
                ref={index === 0 ? ref : undefined}
                className="mt-0.5"
                aria-invalid={invalid}
                aria-describedby={option.description ? `${id}-description` : undefined}
                disabled={disabled || option.disabled}
                checked={value.includes(option.value)}
                onCheckedChange={(checked) => toggle(option.value, checked === true)}
              />
              <div className="grid gap-0.5">
                <Label htmlFor={id} className="leading-snug font-normal">
                  {option.label}
                </Label>
                {option.description ? (
                  <span id={`${id}-description`} className="text-sm text-muted-foreground">
                    {option.description}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </FieldSet>
  );
}
