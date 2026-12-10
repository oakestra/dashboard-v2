import { MoreHorizontalIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '../lib/utils';
import { Button } from './button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './dropdown-menu';

interface RowMenuProps {
  /** Names the menu for screen readers ("Actions for shop"). */
  label: string;
  /** `icon` for a page header next to full-size buttons. */
  size?: 'icon-sm' | 'icon';
  /** `DropdownMenuItem`s or `RowMenuItem`s. */
  children: ReactNode;
}

/** Kebab menu of a list item or page. */
function RowMenu({ label, size = 'icon-sm', children }: RowMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size={size} aria-label={label}>
          <MoreHorizontalIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

interface RowMenuItemProps extends ComponentProps<typeof DropdownMenuItem> {
  /**
   * Why a `disabled` item cannot be chosen, shown as a muted second line inside it. A tooltip
   * cannot work here: a disabled menu item takes no hover or focus.
   */
  disabledReason?: string;
}

/** A `DropdownMenuItem` that can say why it is disabled. */
function RowMenuItem({
  disabledReason,
  disabled,
  className,
  children,
  ...props
}: RowMenuItemProps) {
  if (!disabled || !disabledReason) {
    return (
      <DropdownMenuItem disabled={disabled} className={className} {...props}>
        {children}
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuItem
      disabled
      // Only the label is dimmed, so the reason stays readable.
      className={cn('flex-col items-stretch gap-0.5 data-[disabled]:opacity-100', className)}
      {...props}
    >
      <span className="flex items-center gap-2 opacity-50">{children}</span>
      <span data-slot="row-menu-item-reason" className="text-xs leading-5 text-muted-foreground">
        {disabledReason}
      </span>
    </DropdownMenuItem>
  );
}

export { RowMenu, RowMenuItem, type RowMenuItemProps, type RowMenuProps };
