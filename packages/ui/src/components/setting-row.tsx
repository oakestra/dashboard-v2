import { cloneElement, isValidElement, useId } from 'react';
import type * as React from 'react';
import { cn } from '../lib/utils';
import { Badge } from './badge';
import { Button } from './button';
import { useFieldStatus } from './form-registry';

/** What a control needs to be tied to its row's label, description and error. */
interface SettingControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  disabled?: boolean;
}

interface SettingRowProps extends Omit<React.ComponentProps<'div'>, 'children'> {
  label: React.ReactNode;
  description?: React.ReactNode;
  error?: React.ReactNode;
  /** Marks the row as invalid when the control shows the message itself. Implied by `error`. */
  invalid?: boolean;
  /**
   * `end`: the control sits right of the label (below it when the row gets narrow). `below`: the
   * control gets the full width under the label, for textareas and long inputs.
   */
  control?: 'end' | 'below';
  /**
   * Width of an `end` control. `auto` is the control's own width at every row width, right for
   * switches. `fit` is also the control's own width, but it drops below the label in a narrow row
   * and never takes more than two thirds of a wide one: for a group that may wrap.
   */
  controlWidth?: 'auto' | 'fit' | 'sm' | 'md' | 'lg';
  /** A readout next to the label, such as the current value of a slider. */
  meta?: React.ReactNode;
  /** The value differs from what is saved: shows "Unsaved". */
  dirty?: boolean;
  /** Shows a button that puts the default back. */
  onReset?: () => void;
  resetLabel?: string;
  /** Shown instead of the control for people who may look but not change. */
  readOnlyValue?: React.ReactNode;
  disabled?: boolean;
  /**
   * One control. An element gets `id`, `aria-describedby`, `aria-invalid` and `disabled` added to
   * its own; use a function when those belong on an inner part (the trigger of a `Select`).
   */
  children: React.ReactElement | ((control: SettingControlProps) => React.ReactNode);
}

const controlWidthClassName = {
  auto: '',
  fit: '@md/setting-row:max-w-[66%]',
  sm: '@md/setting-row:w-32',
  md: '@md/setting-row:w-56',
  lg: '@md/setting-row:w-80',
} as const;

/**
 * One setting: label and description on the left, the control on the right. In a `FormSection`
 * with `layout="rows"` the rows get their padding and hairlines from the section.
 */
function SettingRow({
  label,
  description,
  error,
  invalid: invalidProp = false,
  control = 'end',
  controlWidth = 'auto',
  meta,
  dirty = false,
  onReset,
  resetLabel = 'Reset to default',
  readOnlyValue,
  disabled = false,
  id: idProp,
  className,
  children,
  ...props
}: SettingRowProps) {
  const generatedId = useId();
  const own = isValidElement<Partial<SettingControlProps>>(children) ? children.props : undefined;
  const id = own?.id ?? idProp ?? generatedId;
  const descriptionId = `${id}-description`;
  const errorId = `${id}-error`;
  const invalid = invalidProp || Boolean(error);
  useFieldStatus(id, { invalid });

  const describedBy =
    [own?.['aria-describedby'], description ? descriptionId : null, error ? errorId : null]
      .filter(Boolean)
      .join(' ') || undefined;
  const controlProps: SettingControlProps = {
    id,
    'aria-describedby': describedBy,
    'aria-invalid': invalid || own?.['aria-invalid'] || undefined,
    disabled: disabled || own?.disabled || undefined,
  };

  const readOnly = readOnlyValue !== undefined;
  const rendered = readOnly ? (
    <span className="text-sm">{readOnlyValue}</span>
  ) : typeof children === 'function' ? (
    children(controlProps)
  ) : isValidElement<Partial<SettingControlProps>>(children) ? (
    cloneElement(children, controlProps)
  ) : (
    children
  );

  // A switch or checkbox stays beside its label at every width; wider controls drop below.
  const alwaysBeside = control === 'end' && controlWidth === 'auto';

  return (
    <div
      data-slot="setting-row"
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
      className={cn('@container/setting-row min-w-0', className)}
      {...props}
    >
      <div
        className={cn(
          'flex gap-x-6 gap-y-3',
          control === 'below' && 'flex-col',
          control === 'end' &&
            (alwaysBeside
              ? 'items-start justify-between'
              : 'flex-col @md/setting-row:flex-row @md/setting-row:items-start @md/setting-row:justify-between'),
        )}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {/* The id lets a group control (radios, checkboxes) name itself after the label. */}
            {readOnly ? (
              <span id={`${id}-label`} className="text-sm leading-snug font-medium">
                {label}
              </span>
            ) : (
              <label
                id={`${id}-label`}
                htmlFor={id}
                className={cn('text-sm leading-snug font-medium', disabled && 'opacity-50')}
              >
                {label}
              </label>
            )}
            {dirty ? <Badge variant="secondary">Unsaved</Badge> : null}
            {meta ? (
              <span className="ml-auto text-sm text-muted-foreground tabular-nums">{meta}</span>
            ) : null}
          </div>
          {description ? (
            <p id={descriptionId} className="text-sm text-pretty text-muted-foreground">
              {description}
            </p>
          ) : null}
          {error ? (
            <p id={errorId} role="alert" className="text-sm whitespace-pre-line text-destructive">
              {error}
            </p>
          ) : null}
          {onReset && !readOnly ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="-ml-2 text-muted-foreground"
              disabled={disabled}
              onClick={onReset}
            >
              {resetLabel}
            </Button>
          ) : null}
        </div>
        <div
          data-slot="setting-row-control"
          className={cn(
            'min-w-0',
            control === 'end' && 'shrink-0',
            control === 'end' && controlWidthClassName[controlWidth],
          )}
        >
          {rendered}
        </div>
      </div>
    </div>
  );
}

export { SettingRow };
export type { SettingControlProps, SettingRowProps };
