import * as React from 'react';
import { Slider as SliderPrimitive } from 'radix-ui';
import { focusRingClassName } from '../lib/recipes';
import { cn } from '../lib/utils';

interface SliderProps extends React.ComponentProps<typeof SliderPrimitive.Root> {
  thumbLabel?: string | readonly string[];
  thumbValueText?: string;
}

/**
 * `thumbLabel` names the thumb (one label, or one per thumb for a range). Radix reads
 * `aria-label` from the Thumb, not the Root, so a label passed to the Root never reaches the
 * element screen readers focus. `thumbValueText` is what they announce as the value, for sliders
 * whose raw number means nothing to a person, such as a position on a log scale.
 * `aria-describedby` and `aria-invalid` go to the thumbs for the same reason.
 */
function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  thumbLabel,
  thumbValueText,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  ...props
}: SliderProps) {
  const values = React.useMemo(
    () => (Array.isArray(value) ? value : Array.isArray(defaultValue) ? defaultValue : [min]),
    [value, defaultValue, min],
  );
  const labelFor = (index: number) =>
    typeof thumbLabel === 'string' ? thumbLabel : thumbLabel?.[index];

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        'relative flex w-full touch-none items-center select-none data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className="relative grow overflow-hidden rounded-sm bg-foreground/10 data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
      >
        <SliderPrimitive.Range
          data-slot="slider-range"
          className="absolute bg-primary data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
        />
      </SliderPrimitive.Track>
      {values.map((_, index) => (
        <SliderPrimitive.Thumb
          key={index}
          data-slot="slider-thumb"
          aria-label={labelFor(index)}
          aria-valuetext={thumbValueText}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          className={cn(
            'block size-4 shrink-0 rounded-full border border-primary bg-background transition-[box-shadow] hover:ring-2 hover:ring-ring/20 disabled:pointer-events-none aria-invalid:border-destructive',
            focusRingClassName,
          )}
        />
      ))}
    </SliderPrimitive.Root>
  );
}

interface StepSliderProps {
  /** The values to choose from, in order. They are spaced evenly whatever their size. */
  steps: readonly number[];
  value: number;
  onValueChange: (value: number) => void;
  /** Names the thumb for screen readers. */
  label?: string;
  /** The value as a person reads it, announced by screen readers: "2 GB". */
  format?: (value: number) => string;
  /** The short form under each step: "2G". Defaults to `format`. */
  tick?: (value: number) => string;
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: React.AriaAttributes['aria-invalid'];
  disabled?: boolean;
  onBlur?: React.FocusEventHandler<HTMLElement>;
  className?: string;
}

/** The step a value sits on, or the closest one for a value that is none of them. */
function nearestStep(steps: readonly number[], value: number): number {
  let best = 0;
  steps.forEach((step, index) => {
    if (Math.abs(step - value) < Math.abs((steps[best] ?? step) - value)) best = index;
  });
  return best;
}

/**
 * A slider over a fixed list of values, each with the same room on the track, so 512 MB to 16 GB
 * or 100K to 10M stay usable where a linear scale would crowd the small values. For more values
 * than fit a segmented control. A value that is not a step shows at the nearest one and is kept
 * until the thumb moves.
 */
function StepSlider({
  steps,
  value,
  onValueChange,
  label,
  format = String,
  tick = format,
  id,
  disabled,
  onBlur,
  className,
  ...aria
}: StepSliderProps) {
  const index = nearestStep(steps, value);
  const last = steps.length - 1;
  const pick = (next: number) => {
    const step = steps[next];
    if (step !== undefined && step !== value) onValueChange(step);
  };

  return (
    <div data-slot="step-slider" className={cn('flex flex-col gap-2 pt-1', className)}>
      <Slider
        id={id}
        {...aria}
        min={0}
        max={last}
        step={1}
        value={[index]}
        onValueChange={([next]) => pick(next ?? 0)}
        thumbLabel={label}
        thumbValueText={format(value)}
        disabled={disabled}
        onBlur={onBlur}
      />
      {/*
       * Radix keeps the 1rem thumb inside the track, so its centre runs from 0.5rem to
       * 100% - 0.5rem; the labels follow the same line to sit under their step. They are
       * shortcuts for the pointer only: the slider itself takes the keyboard.
       */}
      <div aria-hidden className="relative h-4 text-xs text-muted-foreground">
        {steps.map((step, i) => (
          <button
            key={step}
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={() => pick(i)}
            style={{ left: `calc(0.5rem + (100% - 1rem) * ${last === 0 ? 0 : i / last})` }}
            className={cn(
              'absolute top-0 -translate-x-1/2 whitespace-nowrap tabular-nums transition-colors enabled:cursor-pointer enabled:hover:text-foreground',
              // The edge labels are pulled in so they end with the track instead of overhanging it.
              i === 0 && last > 0 && '-translate-x-2',
              i === last && last > 0 && 'translate-x-[calc(-100%+0.5rem)]',
              step === value && 'font-medium text-foreground',
            )}
          >
            {tick(step)}
          </button>
        ))}
      </div>
    </div>
  );
}

export { Slider, StepSlider };
export type { SliderProps, StepSliderProps };
