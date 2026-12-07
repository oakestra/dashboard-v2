import { Fact, FactList } from '@oakestra/ui';
import type { ReactNode } from 'react';

export interface DefinitionItem {
  label: string;
  value: ReactNode;
}

/** Label/value pairs; entries without a value are skipped so sparse services stay tidy. */
export function DefinitionList({
  items,
  empty = 'Nothing set.',
}: {
  items: readonly DefinitionItem[];
  empty?: string;
}) {
  const shown = items.filter(
    (item) => item.value !== undefined && item.value !== null && item.value !== '',
  );
  if (shown.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  // A fixed label column at every width keeps pairs apart on phones, where stacked label and value
  // would be as far from each other as from the next pair.
  return (
    <FactList className="grid-cols-[minmax(6rem,max-content)_1fr] gap-x-6">
      {shown.map((item) => (
        <Fact key={item.label} label={item.label}>
          {item.value}
        </Fact>
      ))}
    </FactList>
  );
}
