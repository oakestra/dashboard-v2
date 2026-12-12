import { Button, FieldLegend, FieldSet, cn, plural } from '@oakestra/ui';
import { Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

/** What a closed section holds: "None", "2 constraints". */
export function count(n: number, noun: string): string {
  return n === 0 ? 'None' : plural(n, noun);
}

/**
 * A repeating group of the form: its entries are objects with several controls each, which
 * `ListField` (one string per entry) cannot hold.
 */
export function RowList({
  legend,
  addLabel,
  onAdd,
  children,
}: {
  legend: string;
  addLabel: string;
  onAdd: () => void;
  children: ReactNode;
}) {
  return (
    <FieldSet className="gap-2">
      <FieldLegend variant="label" className="mb-1">
        {legend}
      </FieldLegend>
      {children}
      <div>
        <Button type="button" variant="outline" size="sm" onClick={onAdd}>
          <Plus aria-hidden /> {addLabel}
        </Button>
      </div>
    </FieldSet>
  );
}

/**
 * One entry of a `RowList`. `label` names the entry for assistive technology, so controls with
 * generic names inside it (the secret input's "Show value") are not ambiguous between rows.
 */
export function Row({
  label,
  removeLabel,
  onRemove,
  labelled = false,
  children,
}: {
  label: string;
  removeLabel: string;
  onRemove: () => void;
  /** The fields show their labels: the remove button moves down to line up with the inputs. */
  labelled?: boolean;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-start gap-2">
      {children}
      <RemoveButton label={removeLabel} onClick={onRemove} className={cn(labelled && 'mt-7')} />
    </div>
  );
}

export function RemoveButton({
  label,
  onClick,
  className,
}: {
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className={cn('mt-0.5', className)}
      aria-label={label}
      onClick={onClick}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
