import * as React from 'react';
import { cn } from '../lib/utils';

type FactListLayout = 'rows' | 'columns' | 'grid' | 'inline';

const FactListContext = React.createContext<FactListLayout>('rows');

interface FactListProps extends React.ComponentProps<'dl'> {
  /**
   * - `rows` (default): label and value side by side, the label column as wide as its longest label.
   * - `columns`: the same with a fixed label width (`labelWidth`), so lists stacked in a page line up.
   * - `grid`: facts flow in two to four responsive columns, label above value.
   * - `inline`: one wrapping line of "label value" pairs, for a page header `meta`.
   */
  layout?: FactListLayout;
  /** Width of the label column of `columns` (any CSS length). Default `8rem`. */
  labelWidth?: React.CSSProperties['width'];
}

/** Label and value pairs. Put `Fact`s inside, nothing else. */
function FactList({
  layout = 'rows',
  labelWidth = '8rem',
  className,
  style,
  ...props
}: FactListProps) {
  return (
    <FactListContext.Provider value={layout}>
      <dl
        data-slot="fact-list"
        data-layout={layout === 'rows' ? undefined : layout}
        style={
          layout === 'columns'
            ? { ...style, gridTemplateColumns: `${labelWidth} minmax(0,1fr)` }
            : style
        }
        className={cn(
          'text-sm',
          layout === 'rows' && 'grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5',
          layout === 'columns' && 'grid gap-x-4 gap-y-1.5',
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
  if (layout === 'grid' || layout === 'inline') {
    return (
      <div
        data-slot="fact"
        className={cn(
          'min-w-0',
          layout === 'inline' ? 'flex items-baseline gap-1.5' : 'space-y-0.5',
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
export type { FactListLayout, FactListProps, FactProps };
