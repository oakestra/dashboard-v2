import * as React from 'react';
import { cn } from '../lib/utils';

interface MetaListProps extends React.ComponentProps<'span'> {
  /** `xs` for the subline of a list item. */
  size?: 'default' | 'xs';
}

// Callers pass their facts as one fragment (often with nested, conditional fragments), so a
// fragment is opened up: every fact inside gets its own separator. A component that returns a
// fragment stays one fact, because its children are not known before it renders.
function flatten(children: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (
      React.isValidElement<{ children?: React.ReactNode }>(child) &&
      child.type === React.Fragment
    )
      return flatten(child.props.children);
    return child === '' ? [] : [child];
  });
}

/** Short facts on one wrapping line, separated by a middle dot: "4 services · 0/1 running". */
function MetaList({ size = 'default', className, children, ...props }: MetaListProps) {
  const items = flatten(children);
  if (items.length === 0) return null;
  return (
    // A span, so the line may also sit inside a paragraph (`ItemDescription`) or a button.
    <span
      data-slot="meta-list"
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground',
        size === 'xs' ? 'text-xs' : 'text-sm',
        className,
      )}
      {...props}
    >
      {items.map((item, index) => (
        // Keys from nested fragments can repeat after flattening; the order of facts is fixed.
        <React.Fragment key={index}>
          {index > 0 ? (
            <span aria-hidden data-slot="meta-list-separator">
              {'·'}
            </span>
          ) : null}
          {item}
        </React.Fragment>
      ))}
    </span>
  );
}

export { MetaList };
export type { MetaListProps };
