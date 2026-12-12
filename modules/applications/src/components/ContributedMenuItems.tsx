import type { ContributedAction } from '@oakestra/dashboard-sdk';
import { DropdownMenuItem, DropdownMenuSeparator, SourceTag } from '@oakestra/ui';

/**
 * The entries addons contribute to a page's "More actions" menu, behind a separator after the
 * page's own. Renders nothing without contributions.
 */
export function ContributedMenuItems({ actions }: { actions: readonly ContributedAction[] }) {
  if (actions.length === 0) return null;
  return (
    <>
      <DropdownMenuSeparator />
      {actions.map(({ key, label, icon: Icon, destructive, source, select }) => (
        <DropdownMenuItem
          key={key}
          variant={destructive ? 'destructive' : 'default'}
          onSelect={select}
        >
          {Icon ? <Icon /> : null}
          {label}
          {source.remote ? (
            <SourceTag
              className="ml-auto"
              name={source.displayName ?? source.id}
              version={source.version}
            />
          ) : null}
        </DropdownMenuItem>
      ))}
    </>
  );
}
