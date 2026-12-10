import {
  Button,
  Checkbox,
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FormGridItem,
  Input,
  Label,
  PasswordInput,
  RadioGroup,
  RadioGroupItem,
  SecretInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  Slider,
  StoredSecretInput,
  Switch,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  cn,
  useFieldStatus,
  type SecretChange,
  type SettingControlProps,
  type SettingRowProps,
} from '@oakestra/ui';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import type * as React from 'react';
import { useController, type ControllerRenderProps } from 'react-hook-form';

import { useFormUi, type FieldLayout } from './form';

interface BoundFieldProps {
  /** Path of the value in the form, dots for nesting: `router.timeout`. */
  name: string;
  label: React.ReactNode;
  /**
   * Adds a muted "(optional)" after the label. Set it by hand: reading it from the schema would
   * guess wrong for defaults and transforms.
   */
  optional?: boolean;
  description?: React.ReactNode;
  /** Overrides the layout the surrounding form gives its fields. */
  layout?: FieldLayout;
  /** In a `FormGrid`: `full` spans every column. */
  span?: 'auto' | 'full';
  disabled?: boolean;
  /**
   * Stack layout: the label is only read out, not shown. For a field in a repeated row whose
   * column or neighbours already say what it is ("Host port 2" next to "Container port 2").
   */
  hideLabel?: boolean;
  /** Row layout: offers a button that puts this value back. */
  resetTo?: unknown;
  /** Label of that button: "Reset to default (2)". */
  resetLabel?: string;
}

interface ShellOptions extends BoundFieldProps {
  /** Row layout: where the control sits and how wide it is. */
  control?: SettingRowProps['control'];
  controlWidth?: SettingRowProps['controlWidth'];
  /** The value as text, for read-only forms. */
  readOnlyText: (value: unknown) => React.ReactNode;
  /** A readout next to the label in a row. */
  meta?: (value: unknown) => React.ReactNode;
  /** Stack layout: a switch or checkbox sits beside its label. */
  inline?: boolean;
  children: (
    field: ControllerRenderProps,
    control: SettingControlProps,
  ) => React.ReactElement | null;
}

/** Label, description, error and layout around one bound control. */
function FieldShell({
  name,
  label: labelText,
  optional = false,
  description,
  layout: layoutProp,
  span,
  disabled,
  hideLabel = false,
  resetTo,
  resetLabel,
  control,
  controlWidth,
  readOnlyText,
  meta,
  inline = false,
  children,
}: ShellOptions) {
  const { form, formId, layout: formLayout, readOnly } = useFormUi();
  const { field, fieldState } = useController({ name, control: form.control });
  const layout = layoutProp ?? formLayout;
  const id = `${formId}-${name.replace(/[^a-zA-Z0-9]+/g, '-')}`;
  const label = optional ? (
    <>
      {labelText} <span className="font-normal text-muted-foreground">(optional)</span>
    </>
  ) : (
    labelText
  );
  const error = fieldState.error?.message;
  const invalid = fieldState.invalid;
  // SettingRow reports itself; the stacked variant has no row to do it.
  useFieldStatus(`${id}-stack`, { invalid: layout === 'stack' && invalid });

  if (layout === 'row') {
    return (
      <SettingRow
        id={id}
        label={label}
        description={description}
        error={error}
        control={control}
        controlWidth={controlWidth}
        meta={meta?.(field.value)}
        dirty={fieldState.isDirty}
        disabled={disabled}
        // A button that changes nothing is noise on a page of settings at their defaults.
        onReset={
          resetTo === undefined || Object.is(field.value, resetTo)
            ? undefined
            : () => form.setValue(name, resetTo, { shouldDirty: true, shouldValidate: true })
        }
        resetLabel={resetLabel}
        readOnlyValue={readOnly ? readOnlyText(field.value) : undefined}
      >
        {(props) => children(field, props)}
      </SettingRow>
    );
  }

  const descriptionId = `${id}-description`;
  const errorId = `${id}-error`;
  // The label has an id so a group control (radios, checkboxes) can name itself after it.
  const labelNode = (
    <FieldLabel id={`${id}-label`} htmlFor={id} className={cn(hideLabel && 'sr-only')}>
      {label}
    </FieldLabel>
  );
  const controlProps: SettingControlProps = {
    id,
    'aria-describedby':
      [description ? descriptionId : null, error ? errorId : null].filter(Boolean).join(' ') ||
      undefined,
    'aria-invalid': invalid || undefined,
    disabled: disabled || readOnly || undefined,
  };
  const body = inline ? (
    <Field orientation="horizontal" data-invalid={invalid}>
      {children(field, controlProps)}
      <FieldContent>
        {labelNode}
        {description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
        {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      </FieldContent>
    </Field>
  ) : (
    <Field data-invalid={invalid} className="gap-1.5">
      {labelNode}
      {children(field, controlProps)}
      {description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </Field>
  );
  return span ? <FormGridItem span={span}>{body}</FormGridItem> : body;
}

const text = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) || '-' : '-';

interface TextFieldProps
  extends BoundFieldProps, Omit<React.ComponentProps<typeof Input>, 'name' | 'value' | 'onChange'> {
  /** An identifier or machine value: monospaced. */
  mono?: boolean;
  controlWidth?: SettingRowProps['controlWidth'];
}

function TextField({ mono, controlWidth = 'md', className, ...props }: TextFieldProps) {
  const { shell, rest } = split(props);
  return (
    <FieldShell {...shell} controlWidth={controlWidth} readOnlyText={text}>
      {(field, control) => (
        <Input
          {...rest}
          {...control}
          className={cn(mono && 'font-mono', className)}
          name={field.name}
          ref={field.ref}
          value={(field.value as string | undefined) ?? ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    </FieldShell>
  );
}

interface TextareaFieldProps
  extends
    BoundFieldProps,
    Omit<React.ComponentProps<typeof Textarea>, 'name' | 'value' | 'onChange'> {
  mono?: boolean;
}

function TextareaField({ mono, className, ...props }: TextareaFieldProps) {
  const { shell, rest } = split(props);
  return (
    <FieldShell {...shell} control="below" readOnlyText={text}>
      {(field, control) => (
        <Textarea
          {...rest}
          {...control}
          className={cn(mono && 'font-mono', className)}
          name={field.name}
          ref={field.ref}
          value={(field.value as string | undefined) ?? ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    </FieldShell>
  );
}

interface NumberFieldProps
  extends
    BoundFieldProps,
    Omit<React.ComponentProps<typeof Input>, 'name' | 'value' | 'onChange' | 'type'> {
  /** Shown after the input and in read-only text: "jobs", "MB". */
  unit?: string;
  controlWidth?: SettingRowProps['controlWidth'];
}

/** A number, or `null` while the input is empty (so the schema can say it is required). */
function NumberField({ unit, controlWidth = 'sm', className, ...props }: NumberFieldProps) {
  const { shell, rest } = split(props);
  return (
    <FieldShell
      {...shell}
      controlWidth={controlWidth}
      readOnlyText={(value) => (unit && value !== null ? `${text(value)} ${unit}` : text(value))}
    >
      {(field, control) => (
        <div className="flex items-center gap-2">
          <Input
            {...rest}
            {...control}
            type="number"
            inputMode="decimal"
            className={cn('tabular-nums', className)}
            name={field.name}
            ref={field.ref}
            value={(field.value as number | null | undefined) ?? ''}
            onChange={(event) => {
              const next = event.target.valueAsNumber;
              field.onChange(Number.isNaN(next) ? null : next);
            }}
            onBlur={field.onBlur}
          />
          {unit ? <span className="shrink-0 text-sm text-muted-foreground">{unit}</span> : null}
        </div>
      )}
    </FieldShell>
  );
}

interface FieldOption {
  value: string;
  label: string;
  description?: React.ReactNode;
  disabled?: boolean;
}

// Radix Select cannot have an item with an empty value, so "none" travels as this inside the
// component and never reaches the form.
const EMPTY = '__oakestra_empty__';

interface SelectFieldProps extends BoundFieldProps {
  options: readonly FieldOption[];
  /**
   * Adds a first choice that means "none" ("Any cluster", "The default server"). Choosing it
   * stores `emptyValue` in the form.
   */
  emptyOption?: { label: string };
  /** What "none" is stored as. Defaults to an empty string. */
  emptyValue?: '' | null;
  placeholder?: string;
  controlWidth?: SettingRowProps['controlWidth'];
}

function SelectField({
  options,
  emptyOption,
  emptyValue = '',
  placeholder,
  controlWidth = 'md',
  ...shell
}: SelectFieldProps) {
  const labelOf = (value: unknown) =>
    value === '' || value === null || value === undefined
      ? (emptyOption?.label ?? '-')
      : (options.find((option) => option.value === value)?.label ?? text(value));
  return (
    <FieldShell {...shell} controlWidth={controlWidth} readOnlyText={labelOf}>
      {(field, control) => {
        const current = field.value as string | null | undefined;
        const empty = current === '' || current === null || current === undefined;
        return (
          <Select
            name={field.name}
            disabled={control.disabled}
            value={empty ? (emptyOption ? EMPTY : '') : current}
            onValueChange={(next) => field.onChange(next === EMPTY ? emptyValue : next)}
          >
            <SelectTrigger
              ref={field.ref}
              id={control.id}
              aria-describedby={control['aria-describedby']}
              aria-invalid={control['aria-invalid']}
              className="w-full"
              onBlur={field.onBlur}
            >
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
      }}
    </FieldShell>
  );
}

const onOff = (value: unknown): React.ReactNode => (value ? 'On' : 'Off');

function SwitchField(props: BoundFieldProps) {
  return (
    <FieldShell {...props} inline readOnlyText={onOff}>
      {(field, control) => (
        <Switch
          {...control}
          ref={field.ref}
          name={field.name}
          checked={Boolean(field.value)}
          onCheckedChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    </FieldShell>
  );
}

function CheckboxField(props: BoundFieldProps) {
  return (
    <FieldShell {...props} inline readOnlyText={(value) => (value ? 'Yes' : 'No')}>
      {(field, control) => (
        <Checkbox
          {...control}
          ref={field.ref}
          name={field.name}
          checked={Boolean(field.value)}
          onCheckedChange={(checked) => field.onChange(checked === true)}
          onBlur={field.onBlur}
        />
      )}
    </FieldShell>
  );
}

interface CheckboxGroupFieldProps extends BoundFieldProps {
  /** The values that may be picked. The form value is the list of picked ones. */
  options: readonly FieldOption[];
  /** `horizontal` puts short options side by side and wraps them. */
  orientation?: 'vertical' | 'horizontal';
}

/** Several of a few options, as a list of strings in the form. */
function CheckboxGroupField({
  options,
  orientation = 'vertical',
  ...shell
}: CheckboxGroupFieldProps) {
  const labelsOf = (value: unknown) => {
    const picked = Array.isArray(value) ? (value as string[]) : [];
    if (picked.length === 0) return '-';
    return picked
      .map((item) => options.find((option) => option.value === item)?.label ?? item)
      .join(', ');
  };
  return (
    <FieldShell {...shell} control="below" readOnlyText={labelsOf}>
      {(field, control) => {
        const picked = Array.isArray(field.value) ? (field.value as string[]) : [];
        const known = options.map((option) => option.value);
        const toggle = (changed: string, checked: boolean) =>
          field.onChange([
            // The options' order, so equal selections compare equal in request bodies.
            ...known.filter((candidate) =>
              candidate === changed ? checked : picked.includes(candidate),
            ),
            // A value without an option (from an import, say) is not dropped by ticking another.
            ...picked.filter((value) => !known.includes(value)),
          ]);
        return (
          // The row's label points at this group; each checkbox is named by its own option only.
          <div
            id={control.id}
            role="group"
            aria-labelledby={`${control.id}-label`}
            aria-describedby={control['aria-describedby']}
            className={cn(
              orientation === 'horizontal' ? 'flex flex-wrap gap-x-6 gap-y-2' : 'grid gap-3',
            )}
          >
            {options.map((option, index) => {
              const optionId = `${control.id}-${index}`;
              return (
                <div key={option.value} className="flex items-start gap-2">
                  <Checkbox
                    id={optionId}
                    ref={index === 0 ? field.ref : undefined}
                    className="mt-0.5"
                    aria-invalid={control['aria-invalid']}
                    aria-describedby={option.description ? `${optionId}-description` : undefined}
                    disabled={control.disabled || option.disabled}
                    checked={picked.includes(option.value)}
                    onCheckedChange={(checked) => toggle(option.value, checked === true)}
                    onBlur={field.onBlur}
                  />
                  <div className="grid gap-0.5">
                    <Label htmlFor={optionId} className="leading-snug font-normal">
                      {option.label}
                    </Label>
                    {option.description ? (
                      <span
                        id={`${optionId}-description`}
                        className="text-sm text-muted-foreground"
                      >
                        {option.description}
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        );
      }}
    </FieldShell>
  );
}

interface ChoiceFieldProps extends BoundFieldProps {
  /** A few choices that deserve a sentence each. For many plain ones use `SelectField`. */
  options: readonly FieldOption[];
}

/** One of a few options, each with room for a description. */
function ChoiceField({ options, ...shell }: ChoiceFieldProps) {
  return (
    <FieldShell
      {...shell}
      control="below"
      readOnlyText={(value) => options.find((option) => option.value === value)?.label ?? '-'}
    >
      {(field, control) => (
        <RadioGroup
          aria-labelledby={`${control.id}-label`}
          aria-describedby={control['aria-describedby']}
          aria-invalid={control['aria-invalid']}
          disabled={control.disabled}
          name={field.name}
          value={(field.value as string | undefined) ?? ''}
          onValueChange={field.onChange}
        >
          {options.map((option, index) => {
            const optionId = `${control.id}-${option.value}`;
            return (
              <Field key={option.value} orientation="horizontal">
                <RadioGroupItem
                  // The row's label points at the first option, so clicking it lands in the group.
                  id={index === 0 ? control.id : optionId}
                  ref={index === 0 ? field.ref : undefined}
                  value={option.value}
                  disabled={option.disabled}
                  aria-describedby={option.description ? `${optionId}-description` : undefined}
                  onBlur={field.onBlur}
                />
                <FieldContent>
                  <FieldLabel htmlFor={index === 0 ? control.id : optionId} className="font-normal">
                    {option.label}
                  </FieldLabel>
                  {option.description ? (
                    <FieldDescription id={`${optionId}-description`}>
                      {option.description}
                    </FieldDescription>
                  ) : null}
                </FieldContent>
              </Field>
            );
          })}
        </RadioGroup>
      )}
    </FieldShell>
  );
}

interface SegmentedFieldProps extends BoundFieldProps {
  /** Two to five short, exclusive choices: "Off", "Suggest", "Apply". */
  options: readonly Omit<FieldOption, 'description'>[];
}

function SegmentedField({ options, ...shell }: SegmentedFieldProps) {
  return (
    <FieldShell
      {...shell}
      readOnlyText={(value) => options.find((option) => option.value === value)?.label ?? '-'}
    >
      {(field, control) => (
        // The wrapper takes the field's full width, so the group keeps its own: a stretched group
        // would draw its shadow across the whole row.
        <div>
          <ToggleGroup
            type="single"
            variant="outline"
            id={control.id}
            aria-labelledby={`${control.id}-label`}
            aria-describedby={control['aria-describedby']}
            aria-invalid={control['aria-invalid']}
            disabled={control.disabled}
            value={(field.value as string | undefined) ?? ''}
            // Radix reports "" when the active item is clicked again; one choice always stays set.
            onValueChange={(next) => {
              if (next) field.onChange(next);
            }}
            onBlur={field.onBlur}
          >
            {options.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="flex-none px-3"
              >
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}
    </FieldShell>
  );
}

interface SliderFieldProps extends BoundFieldProps {
  min: number;
  max: number;
  step?: number;
  /** Turns the number into what a person reads: `(value) => formatMegabytes(value)`. */
  format?: (value: number) => string;
}

function SliderField({ min, max, step, format = String, ...shell }: SliderFieldProps) {
  const show = (value: unknown) => (typeof value === 'number' ? format(value) : '-');
  return (
    <FieldShell {...shell} controlWidth="md" meta={show} readOnlyText={show}>
      {(field, control) => {
        const value = typeof field.value === 'number' ? field.value : min;
        return (
          <Slider
            id={control.id}
            aria-describedby={control['aria-describedby']}
            disabled={control.disabled}
            min={min}
            max={max}
            step={step}
            value={[value]}
            thumbLabel={typeof shell.label === 'string' ? shell.label : undefined}
            thumbValueText={format(value)}
            onValueChange={([next]) => field.onChange(next)}
            onBlur={field.onBlur}
          />
        );
      }}
    </FieldShell>
  );
}

interface SecretFieldProps
  extends
    BoundFieldProps,
    Omit<React.ComponentProps<typeof SecretInput>, 'name' | 'value' | 'onChange'> {
  /**
   * The backend already holds a value it never sends back. The form value is then a
   * `SecretChange` (`keep`, `replace` or `clear`) instead of a string; start it at
   * `{ action: 'keep' }`.
   */
  stored?: boolean;
  /** With `stored`: offers to remove the value. */
  clearable?: boolean;
  controlWidth?: SettingRowProps['controlWidth'];
}

/** A secret for a workload or integration. Never shown as text, not even read-only. */
function SecretField({ stored, clearable, controlWidth = 'lg', ...props }: SecretFieldProps) {
  const { shell, rest } = split(props);
  const writeOnly = stored !== undefined;
  return (
    <FieldShell
      {...shell}
      controlWidth={controlWidth}
      readOnlyText={(value) => (stored || (!writeOnly && value) ? 'Stored' : 'Not set')}
    >
      {(field, control) =>
        writeOnly ? (
          <StoredSecretInput
            {...rest}
            {...control}
            stored={stored}
            clearable={clearable}
            name={field.name}
            value={(field.value as SecretChange | undefined) ?? { action: 'keep' }}
            onValueChange={field.onChange}
            onBlur={field.onBlur}
          />
        ) : (
          <SecretInput
            {...rest}
            {...control}
            ref={field.ref}
            name={field.name}
            value={(field.value as string | undefined) ?? ''}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )
      }
    </FieldShell>
  );
}

interface PasswordFieldProps
  extends
    BoundFieldProps,
    Omit<React.ComponentProps<typeof PasswordInput>, 'name' | 'value' | 'onChange'> {
  controlWidth?: SettingRowProps['controlWidth'];
}

/** The user's own password. Password managers may fill and store it. */
function PasswordField({ controlWidth = 'lg', ...props }: PasswordFieldProps) {
  const { shell, rest } = split(props);
  return (
    <FieldShell {...shell} controlWidth={controlWidth} readOnlyText={() => '-'}>
      {(field, control) => (
        <PasswordInput
          {...rest}
          {...control}
          ref={field.ref}
          name={field.name}
          value={(field.value as string | undefined) ?? ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    </FieldShell>
  );
}

interface ListFieldProps extends BoundFieldProps {
  /** Names one entry: "argument" gives "Add argument" and "Remove argument 2". */
  itemLabel: string;
  placeholder?: string;
  mono?: boolean;
}

/** A list of strings, one input per entry. */
function ListField({ itemLabel, placeholder, mono, ...shell }: ListFieldProps) {
  return (
    <FieldShell
      {...shell}
      control="below"
      readOnlyText={(value) => (Array.isArray(value) && value.length > 0 ? value.join(', ') : '-')}
    >
      {(field, control) => {
        const items = Array.isArray(field.value) ? (field.value as string[]) : [];
        const update = (next: string[]) => field.onChange(next);
        return (
          <div className="flex flex-col gap-2">
            {items.map((item, index) => (
              <div key={index} className="flex items-center gap-2">
                <Input
                  id={index === 0 ? control.id : undefined}
                  aria-label={`${itemLabel} ${index + 1}`}
                  aria-describedby={control['aria-describedby']}
                  aria-invalid={control['aria-invalid']}
                  disabled={control.disabled}
                  className={cn(mono && 'font-mono')}
                  placeholder={placeholder}
                  value={item}
                  onChange={(event) =>
                    update(items.map((other, at) => (at === index ? event.target.value : other)))
                  }
                  onBlur={field.onBlur}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${itemLabel} ${index + 1}`}
                  disabled={control.disabled}
                  onClick={() => update(items.filter((_, at) => at !== index))}
                >
                  <Trash2Icon aria-hidden />
                </Button>
              </div>
            ))}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                id={items.length === 0 ? control.id : undefined}
                disabled={control.disabled}
                onClick={() => update([...items, ''])}
              >
                <PlusIcon aria-hidden />
                Add {itemLabel}
              </Button>
            </div>
          </div>
        );
      }}
    </FieldShell>
  );
}

/** Separates what the shell needs from what goes to the control. */
function split<P extends BoundFieldProps>(props: P) {
  const {
    name,
    label,
    optional,
    description,
    layout,
    span,
    disabled,
    hideLabel,
    resetTo,
    resetLabel,
    ...rest
  } = props;
  return {
    shell: {
      name,
      label,
      optional,
      description,
      layout,
      span,
      disabled,
      hideLabel,
      resetTo,
      resetLabel,
    },
    rest,
  };
}

export {
  CheckboxField,
  CheckboxGroupField,
  ChoiceField,
  ListField,
  NumberField,
  PasswordField,
  SecretField,
  SegmentedField,
  SelectField,
  SliderField,
  SwitchField,
  TextField,
  TextareaField,
};
export type {
  BoundFieldProps,
  CheckboxGroupFieldProps,
  ChoiceFieldProps,
  FieldOption,
  ListFieldProps,
  NumberFieldProps,
  PasswordFieldProps,
  SecretFieldProps,
  SegmentedFieldProps,
  SelectFieldProps,
  SliderFieldProps,
  TextFieldProps,
  TextareaFieldProps,
};
