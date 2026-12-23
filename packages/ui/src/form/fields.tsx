import {
  Button,
  Checkbox,
  CheckboxGroup,
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FormGridItem,
  Input,
  OptionSelect,
  PasswordInput,
  RadioGroup,
  RadioGroupItem,
  SecretInput,
  SettingRow,
  Slider,
  StepSlider,
  StoredSecretInput,
  Switch,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
  cn,
  useFieldStatus,
  type Option,
  type SecretChange,
  type SettingControlProps,
  type SettingRowProps,
} from '@oakestra/ui';
import { Combobox, type ComboboxProps, type ComboboxSource } from '@oakestra/ui/combobox';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type * as React from 'react';
import { useController, type ControllerRenderProps } from 'react-hook-form';

import { useFormUi, type FieldLayout } from './form';
import { collectErrors, registerStoredSecret, type FieldProblem } from './schema-form';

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
  /** The control shows errors of single entries itself; only one of the whole value goes here. */
  entryErrors?: boolean;
  children: (
    field: ControllerRenderProps,
    control: SettingControlProps,
    problems: readonly FieldProblem[],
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
  entryErrors = false,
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
  // The value may be a list or an object, whose errors sit on its entries.
  const problems = collectErrors(fieldState.error);
  const error = (entryErrors ? problems.find(({ path }) => path === '') : problems[0])?.message;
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
        invalid={invalid}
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
        {(props) => children(field, props, problems)}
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
      {children(field, controlProps, problems)}
      <FieldContent>
        {labelNode}
        {description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
        {error ? <FieldError id={errorId}>{error}</FieldError> : null}
      </FieldContent>
    </Field>
  ) : (
    <Field data-invalid={invalid} className="gap-1.5">
      {labelNode}
      {children(field, controlProps, problems)}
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

const labelIn = (options: readonly Option[] | undefined, value: unknown) =>
  options?.find((option) => option.value === value)?.label;

interface SelectFieldProps extends BoundFieldProps {
  options: readonly Option[];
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
      : (labelIn(options, value) ?? text(value));
  return (
    <FieldShell {...shell} controlWidth={controlWidth} readOnlyText={labelOf}>
      {(field, control) => {
        const props = {
          ...control,
          ref: field.ref,
          name: field.name,
          className: 'w-full',
          options,
          placeholder,
          value: (field.value as string | null | undefined) ?? '',
          onBlur: field.onBlur,
        };
        return emptyOption ? (
          <OptionSelect
            {...props}
            emptyOption={emptyOption}
            onValueChange={(next) => field.onChange(next === '' ? emptyValue : next)}
          />
        ) : (
          <OptionSelect {...props} onValueChange={field.onChange} />
        );
      }}
    </FieldShell>
  );
}

type ComboboxFieldProps = BoundFieldProps &
  ComboboxSource & {
    /** The text for the saved value while its option is not known, such as before a search. */
    valueLabel?: string;
    placeholder?: string;
    searchPlaceholder?: string;
    emptyText?: React.ReactNode;
    renderOption?: ComboboxProps['renderOption'];
    allowCustom?: ComboboxProps['allowCustom'];
    controlWidth?: SettingRowProps['controlWidth'];
  };

/**
 * One of many options, with a search: a user, a service, a cluster. For a short list use
 * `SelectField`. "None" is an option whose value is an empty string.
 */
function ComboboxField({
  options,
  loadOptions,
  valueLabel,
  placeholder,
  searchPlaceholder,
  emptyText,
  renderOption,
  allowCustom,
  controlWidth = 'md',
  ...shell
}: ComboboxFieldProps) {
  const source: ComboboxSource = options ? { options } : { loadOptions };
  return (
    <FieldShell
      {...shell}
      controlWidth={controlWidth}
      readOnlyText={(value) =>
        labelIn(options, value) ?? (value ? (valueLabel ?? text(value)) : '-')
      }
    >
      {(field, control) => (
        <Combobox
          {...control}
          {...source}
          ref={field.ref}
          label={typeof shell.label === 'string' ? shell.label : 'Options'}
          aria-labelledby={`${control.id}-label`}
          value={(field.value as string | null | undefined) ?? null}
          onValueChange={field.onChange}
          onBlur={field.onBlur}
          valueLabel={valueLabel}
          placeholder={placeholder}
          searchPlaceholder={searchPlaceholder}
          emptyText={emptyText}
          renderOption={renderOption}
          allowCustom={allowCustom}
        />
      )}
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
  options: readonly Option[];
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
    return picked.map((item) => labelIn(options, item) ?? item).join(', ');
  };
  return (
    <FieldShell {...shell} control="below" readOnlyText={labelsOf}>
      {(field, control) => (
        // The row's label names the group; each checkbox is named by its own option only.
        <CheckboxGroup
          id={control.id}
          ref={field.ref}
          aria-labelledby={`${control.id}-label`}
          aria-describedby={control['aria-describedby']}
          aria-invalid={control['aria-invalid']}
          disabled={control.disabled}
          orientation={orientation}
          options={options}
          value={Array.isArray(field.value) ? (field.value as string[]) : []}
          onValueChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    </FieldShell>
  );
}

interface ChoiceFieldProps extends BoundFieldProps {
  /** A few choices that deserve a sentence each. For many plain ones use `SelectField`. */
  options: readonly Option[];
}

/** One of a few options, each with room for a description. */
function ChoiceField({ options, ...shell }: ChoiceFieldProps) {
  return (
    <FieldShell {...shell} control="below" readOnlyText={(value) => labelIn(options, value) ?? '-'}>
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
  options: readonly Omit<Option, 'description'>[];
}

function SegmentedField({ options, ...shell }: SegmentedFieldProps) {
  return (
    <FieldShell {...shell} readOnlyText={(value) => labelIn(options, value) ?? '-'}>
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

interface PresetOption {
  /** `null` is a value of its own, such as "Unlimited" or "Automatic". */
  value: number | null;
  /** Short, it sits in a segment: "1M", "30 min", "Unlimited". */
  label: string;
}

interface PresetFieldProps extends BoundFieldProps {
  /** Two to four values people usually want. The last segment, "Custom", is added by the field. */
  presets: readonly PresetOption[];
  customLabel?: string;
  /** Shown after the custom input and in read-only text: "tokens", "MB". */
  unit?: string;
  placeholder?: string;
  /**
   * Turns what was typed into the number, `null` when it is not one. The default takes a plain
   * number; pass your own to accept shorthand such as "1.5M".
   */
  parse?: (text: string) => number | null;
  /** The number as the custom input and read-only text show it. Must be something `parse` reads. */
  format?: (value: number) => string;
  /** Names the custom input for screen readers. Defaults to "<label>: custom value". */
  customInputLabel?: string;
}

const CUSTOM = 'custom';

// A comma counts only between groups of three digits. "1,5" is a decimal in much of Europe and
// must not be saved as 15.
const PLAIN_NUMBER = /^-?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)$/;

const parsePlainNumber = (text: string): number | null => {
  const trimmed = text.trim();
  return PLAIN_NUMBER.test(trimmed) ? Number(trimmed.replaceAll(',', '')) : null;
};

/**
 * A number that is usually one of a few values and sometimes any other: the usual ones are
 * segments, "Custom" opens an input. While Custom is chosen and the input is empty or not a
 * number, the value is `NaN`, never `null`: `null` may be a preset ("Unlimited"), and an empty
 * input must not save as that. `z.number()` rejects `NaN`, so the schema's message shows.
 */
function PresetField({
  presets,
  customLabel = 'Custom',
  unit,
  placeholder,
  parse = parsePlainNumber,
  format = String,
  customInputLabel,
  ...shell
}: PresetFieldProps) {
  const presetIndex = (value: unknown) => presets.findIndex((preset) => preset.value === value);
  const show = (value: unknown) => {
    const preset = presets[presetIndex(value)];
    if (preset) return preset.label;
    if (typeof value !== 'number' || Number.isNaN(value)) return '-';
    return unit ? `${format(value)} ${unit}` : format(value);
  };
  const inputLabel =
    customInputLabel ??
    (typeof shell.label === 'string' ? `${shell.label}: custom value` : 'Custom value');
  return (
    <FieldShell {...shell} controlWidth="fit" readOnlyText={show}>
      {(field, control) => (
        <PresetControl
          field={field}
          control={control}
          presets={presets}
          customLabel={customLabel}
          unit={unit}
          placeholder={placeholder}
          parse={parse}
          format={format}
          inputLabel={inputLabel}
        />
      )}
    </FieldShell>
  );
}

function PresetControl({
  field,
  control,
  presets,
  customLabel,
  unit,
  placeholder,
  parse,
  format,
  inputLabel,
}: {
  field: ControllerRenderProps;
  control: SettingControlProps;
  presets: readonly PresetOption[];
  customLabel: string;
  unit?: string;
  placeholder?: string;
  parse: (text: string) => number | null;
  format: (value: number) => string;
  inputLabel: string;
}) {
  const value: unknown = field.value;
  const index = presets.findIndex((preset) => preset.value === value);
  // Custom stays open while the typed number happens to equal a preset: the input must not
  // vanish under the cursor on the way from 1,000,000 to 10,000,000.
  const [customOpen, setCustomOpen] = useState(false);
  // The text as typed, kept while it differs from how `format` would write the value ("1.5m").
  const [draft, setDraft] = useState<string | null>(null);
  // When the value changes from outside (reset to default, Discard, a refetch), the choice and the
  // text follow it again.
  const [ownValue, setOwnValue] = useState(value);
  if (!Object.is(ownValue, value)) {
    setOwnValue(value);
    setCustomOpen(false);
    setDraft(null);
  }
  const change = (next: number | null) => {
    setOwnValue(next);
    field.onChange(next);
  };
  const focusInput = useRef(false);
  const lastNumber = useRef<number | null>(null);
  const isNumber = typeof value === 'number' && !Number.isNaN(value);

  const custom = customOpen || index === -1;
  const text = draft ?? (isNumber ? format(value) : '');

  return (
    // Right-aligned beside the label of a settings row, left-aligned where the row has stacked
    // or the field sits in a dialog; the input wraps below the segments when both do not fit.
    <div className="flex flex-wrap items-center gap-2 @md/setting-row:justify-end">
      <ToggleGroup
        type="single"
        variant="outline"
        id={control.id}
        aria-labelledby={`${control.id}-label`}
        aria-describedby={control['aria-describedby']}
        aria-invalid={custom ? undefined : control['aria-invalid']}
        disabled={control.disabled}
        value={custom ? CUSTOM : String(index)}
        // Radix reports "" when the active item is clicked again; one choice always stays set.
        onValueChange={(next) => {
          if (!next) return;
          setDraft(null);
          if (isNumber) lastNumber.current = value;
          if (next === CUSTOM) {
            setCustomOpen(true);
            focusInput.current = true;
            // Custom starts from the number on screen, so choosing it changes nothing yet. Coming
            // from a preset without a number ("Unlimited") it starts from the last one seen.
            if (!isNumber) change(lastNumber.current ?? Number.NaN);
            return;
          }
          setCustomOpen(false);
          change(presets[Number(next)]?.value ?? null);
        }}
        onBlur={field.onBlur}
      >
        {presets.map((preset, i) => (
          <ToggleGroupItem key={preset.label} value={String(i)} className="flex-none px-3">
            {preset.label}
          </ToggleGroupItem>
        ))}
        <ToggleGroupItem value={CUSTOM} className="flex-none px-3">
          {customLabel}
        </ToggleGroupItem>
      </ToggleGroup>
      {custom ? (
        <div className="flex items-center gap-2">
          <Input
            ref={(element) => {
              field.ref(element);
              if (element && focusInput.current) {
                focusInput.current = false;
                element.focus();
                element.select();
              }
            }}
            name={field.name}
            aria-label={inputLabel}
            aria-describedby={control['aria-describedby']}
            aria-invalid={control['aria-invalid']}
            disabled={control.disabled}
            inputMode="decimal"
            autoComplete="off"
            placeholder={placeholder}
            className="w-32 text-right tabular-nums"
            value={text}
            onChange={(event) => {
              const typed = event.target.value;
              setCustomOpen(true);
              setDraft(typed);
              change(typed.trim() === '' ? Number.NaN : (parse(typed) ?? Number.NaN));
            }}
            onBlur={() => {
              // A number is rewritten the standard way; text that is none stays to be fixed.
              if (isNumber) setDraft(null);
              field.onBlur();
            }}
          />
          {unit ? <span className="shrink-0 text-sm text-muted-foreground">{unit}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

interface SliderFieldProps extends BoundFieldProps {
  /** The range of a continuous slider. Not needed with `steps`. */
  min?: number;
  max?: number;
  step?: number;
  /**
   * A fixed list of values instead of a range, spaced evenly whatever their size: memory from
   * 512 MB to 16 GB. For more usual values than fit the segments of a `PresetField`.
   */
  steps?: readonly number[];
  /** Turns the number into what a person reads: `(value) => formatMegabytes(value)`. */
  format?: (value: number) => string;
  /** With `steps`: the short form under each step, "2G". Defaults to `format`. */
  tick?: (value: number) => string;
}

function SliderField({
  min = 0,
  max = 100,
  step,
  steps,
  format = String,
  tick,
  ...shell
}: SliderFieldProps) {
  const show = (value: unknown) => (typeof value === 'number' ? format(value) : '-');
  const label = typeof shell.label === 'string' ? shell.label : undefined;
  return (
    // The step labels need the room, a plain track does not.
    <FieldShell {...shell} controlWidth={steps ? 'lg' : 'md'} meta={show} readOnlyText={show}>
      {(field, control) => {
        if (steps) {
          return (
            <StepSlider
              id={control.id}
              aria-describedby={control['aria-describedby']}
              aria-invalid={control['aria-invalid']}
              disabled={control.disabled}
              steps={steps}
              value={typeof field.value === 'number' ? field.value : (steps[0] ?? 0)}
              label={label}
              format={format}
              tick={tick}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
            />
          );
        }
        const value = typeof field.value === 'number' ? field.value : min;
        return (
          <Slider
            id={control.id}
            aria-describedby={control['aria-describedby']}
            aria-invalid={control['aria-invalid']}
            disabled={control.disabled}
            min={min}
            max={max}
            step={step}
            value={[value]}
            thumbLabel={label}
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
   * Whether the backend already holds a value, which it never sends back. Given, `false` included,
   * the form value is a `SecretChange` (`keep`, `replace` or `clear`, see `secretChangeSchema`)
   * instead of a string. Start it at `{ action: 'keep' }`; a save puts it back there.
   */
  stored?: boolean;
  /** With `stored`: offers to remove the value. */
  clearable?: boolean;
  controlWidth?: SettingRowProps['controlWidth'];
}

/** A secret for a workload or integration. Never shown as text, not even read-only. */
function SecretField({ stored, clearable, controlWidth = 'lg', ...props }: SecretFieldProps) {
  const { shell, rest } = split(props);
  const { control: formControl } = useFormUi().form;
  const writeOnly = stored !== undefined;
  useEffect(() => {
    if (writeOnly) registerStoredSecret(formControl, props.name);
  }, [writeOnly, formControl, props.name]);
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
            ref={field.ref}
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
      entryErrors
      readOnlyText={(value) => (Array.isArray(value) && value.length > 0 ? value.join(', ') : '-')}
    >
      {(field, control, problems) => {
        const items = Array.isArray(field.value) ? (field.value as string[]) : [];
        const listInvalid = problems.some(({ path }) => path === '');
        const update = (next: string[]) => field.onChange(next);
        return (
          <div role="group" aria-labelledby={`${control.id}-label`} className="flex flex-col gap-2">
            {items.map((item, index) => {
              const problem = problems.find(
                ({ path }) => path === String(index) || path.startsWith(`${index}.`),
              );
              const errorId = `${control.id}-${index}-error`;
              return (
                <div key={index} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <Input
                      id={index === 0 ? control.id : undefined}
                      aria-label={`${itemLabel} ${index + 1}`}
                      aria-describedby={
                        [control['aria-describedby'], problem ? errorId : null]
                          .filter(Boolean)
                          .join(' ') || undefined
                      }
                      aria-invalid={listInvalid || problem !== undefined || undefined}
                      disabled={control.disabled}
                      className={cn(mono && 'font-mono')}
                      placeholder={placeholder}
                      value={item}
                      onChange={(event) =>
                        update(
                          items.map((other, at) => (at === index ? event.target.value : other)),
                        )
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
                  {problem?.message ? (
                    <FieldError id={errorId}>{problem.message}</FieldError>
                  ) : null}
                </div>
              );
            })}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-describedby={items.length === 0 ? control['aria-describedby'] : undefined}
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
  ComboboxField,
  FieldShell,
  ListField,
  NumberField,
  PasswordField,
  PresetField,
  SecretField,
  SegmentedField,
  SelectField,
  SliderField,
  SwitchField,
  TextField,
  TextareaField,
  split,
};
export type {
  BoundFieldProps,
  CheckboxGroupFieldProps,
  ChoiceFieldProps,
  ComboboxFieldProps,
  ListFieldProps,
  NumberFieldProps,
  PasswordFieldProps,
  PresetFieldProps,
  PresetOption,
  SecretFieldProps,
  SegmentedFieldProps,
  SelectFieldProps,
  SliderFieldProps,
  TextFieldProps,
  TextareaFieldProps,
};
