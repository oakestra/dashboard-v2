import * as React from 'react';
import { cn } from '../lib/utils';

type FactListLayout = 'rows' | 'columns' | 'grid' | 'inline';

/** `stacking` is `rows` or `columns` with a label column too wide for a phone. */
const FactListContext = React.createContext<FactListLayout | 'stacking'>('rows');

/**
 * Width of the label column. `auto` is as wide as the longest label; `sm`, `md` and `lg` are
 * 7rem, 10rem and 12rem, for lists stacked on one page that should line up; any other value is
 * a CSS grid track (`8rem`, `minmax(6rem,max-content)`). With `md` and `lg` the label goes above
 * the value while the list is narrow.
 */
type FactLabelWidth = 'auto' | 'sm' | 'md' | 'lg' | (string & {});

const LABEL_WIDTHS: Record<string, string> = {
  auto: 'max-content',
  sm: '7rem',
  md: '10rem',
  lg: '12rem',
};

interface FactListProps extends React.ComponentProps<'dl'> {
  /**
   * - `rows` (default): label and value side by side, the label column as wide as its longest
   *   label unless `labelWidth` says otherwise.
   * - `columns`: the same with a fixed label width (`labelWidth`, default `8rem`).
   * - `grid`: facts flow in two to four responsive columns, label above value.
   * - `inline`: one wrapping line of "label value" pairs, for a page header `meta`.
   */
  layout?: FactListLayout;
  /** Width of the label column of `rows` and `columns`. */
  labelWidth?: FactLabelWidth;
}

/** Label and value pairs. Put `Fact`s inside, nothing else. */
function FactList({ layout = 'rows', labelWidth, className, style, ...props }: FactListProps) {
  const sideBySide = layout === 'rows' || layout === 'columns';
  const width = labelWidth ?? (layout === 'columns' ? '8rem' : undefined);
  const track = width === undefined ? undefined : (LABEL_WIDTHS[width] ?? width);
  const stacking = sideBySide && (width === 'md' || width === 'lg');
  return (
    <FactListContext.Provider value={stacking ? 'stacking' : layout}>
      <dl
        data-slot="fact-list"
        data-layout={layout === 'rows' ? undefined : layout}
        style={
          stacking
            ? ({ ...style, '--fact-label': track } as React.CSSProperties)
            : sideBySide && track !== undefined
              ? { ...style, gridTemplateColumns: `${track} minmax(0,1fr)` }
              : style
        }
        className={cn(
          'text-sm',
          stacking && '@container grid gap-y-2',
          // Baseline alignment keeps a label level with its value when the value is taller than a
          // line of text: a badge, a copy button, an inline code chip.
          sideBySide && !stacking && 'grid items-baseline gap-x-4 gap-y-1.5',
          sideBySide && track === undefined && 'grid-cols-[auto_minmax(0,1fr)]',
          layout === 'grid' && 'grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-3 xl:grid-cols-4',
          layout === 'inline' && 'flex flex-wrap items-baseline gap-x-4 gap-y-1',
          className,
        )}
        {...props}
      />
    </FactListContext.Provider>
  );
}

interface FactProps {
  label: React.ReactNode;
  /** The value. `undefined`, `null` and `''` leave the whole row out, so callers need no guard. */
  children?: React.ReactNode;
}

/** One entry of a `FactList`. */
function Fact({ label, children }: FactProps) {
  const layout = React.useContext(FactListContext);
  if (children === undefined || children === null || children === '') return null;
  if (layout === 'grid' || layout === 'inline' || layout === 'stacking') {
    return (
      <div
        data-slot="fact"
        className={cn(
          'min-w-0',
          layout === 'inline' && 'flex items-baseline gap-1.5',
          layout === 'grid' && 'space-y-0.5',
          // Every row is its own grid; the fixed label width lines them up.
          layout === 'stacking' &&
            'grid gap-x-4 @md:grid-cols-[var(--fact-label)_minmax(0,1fr)] @md:items-baseline',
        )}
      >
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="min-w-0 wrap-break-word">{children}</dd>
      </div>
    );
  }
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 wrap-break-word">{children}</dd>
    </>
  );
}

export { Fact, FactList };
export type { FactLabelWidth, FactListLayout, FactListProps, FactProps };
