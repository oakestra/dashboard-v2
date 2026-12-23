import type * as React from 'react';
import { focusRingClassName, overlayTitleClassName } from '../lib/recipes';
import { useReturnFocus } from '../lib/use-return-focus';
import { cn } from '../lib/utils';
import { XIcon } from 'lucide-react';
import { Dialog as SheetPrimitive } from 'radix-ui';

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger({ ...props }: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({ ...props }: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({ ...props }: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        'fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0',
        className,
      )}
      {...props}
    />
  );
}

/**
 * Width of a left or right sheet from `sm` up; top and bottom sheets span the viewport. `xl` is
 * wider than the `sm` breakpoint itself, so it is capped at the viewport minus the margins.
 */
type SheetSize = 'sm' | 'md' | 'lg' | 'xl';

const sheetSizeClassName: Record<SheetSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-xl',
  xl: 'sm:max-w-[min(48rem,calc(100%-1rem))]',
};

type SheetSide = 'top' | 'right' | 'bottom' | 'left';

/**
 * `floating` is a surface above the page: a margin on every side and the dialog's radius, the
 * same geometry as the page panel. `flush` sits on the viewport edge and is for app chrome that
 * slides in, such as the navigation on a phone.
 */
type SheetVariant = 'floating' | 'flush';

// A floating sheet slides its own size plus the margin, otherwise a strip of it shows before it
// moves. It fills a phone's width up to the margins; from `sm` the size caps it. The classes are
// spelled out because Tailwind only finds literal names.
const sheetSideClassName: Record<SheetVariant, Record<SheetSide, string>> = {
  floating: {
    right:
      'inset-y-2 right-2 w-full max-w-[calc(100%-1rem)] data-[state=closed]:slide-out-to-right-[length:calc(100%+0.5rem)] data-[state=open]:slide-in-from-right-[length:calc(100%+0.5rem)]',
    left: 'inset-y-2 left-2 w-full max-w-[calc(100%-1rem)] data-[state=closed]:slide-out-to-left-[length:calc(100%+0.5rem)] data-[state=open]:slide-in-from-left-[length:calc(100%+0.5rem)]',
    top: 'inset-x-2 top-2 max-h-[calc(100dvh-1rem)] data-[state=closed]:slide-out-to-top-[length:calc(100%+0.5rem)] data-[state=open]:slide-in-from-top-[length:calc(100%+0.5rem)]',
    bottom:
      'inset-x-2 bottom-2 max-h-[calc(100dvh-1rem)] data-[state=closed]:slide-out-to-bottom-[length:calc(100%+0.5rem)] data-[state=open]:slide-in-from-bottom-[length:calc(100%+0.5rem)]',
  },
  flush: {
    right:
      'inset-y-0 right-0 h-full w-3/4 border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right',
    left: 'inset-y-0 left-0 h-full w-3/4 border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left',
    top: 'inset-x-0 top-0 h-auto border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top',
    bottom:
      'inset-x-0 bottom-0 h-auto border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom',
  },
};

interface SheetContentProps extends React.ComponentProps<typeof SheetPrimitive.Content> {
  side?: SheetSide;
  showCloseButton?: boolean;
  size?: SheetSize;
  variant?: SheetVariant;
}

function SheetContent({
  className,
  children,
  side = 'right',
  showCloseButton = true,
  size = 'sm',
  variant = 'floating',
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: SheetContentProps) {
  const returnFocus = useReturnFocus(onCloseAutoFocus);
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        // Radix would focus the first control, which in a sheet is whatever comes first: a copy
        // button that then shows a ring, or the action in the footer. Focus the panel instead;
        // Tab goes on from there. A caller that prevents the default keeps Radix's behaviour.
        onOpenAutoFocus={(event) => {
          onOpenAutoFocus?.(event);
          if (event.defaultPrevented) return;
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={returnFocus.onCloseAutoFocus}
        className={cn(
          'fixed z-50 flex flex-col gap-4 bg-popover shadow-lg ease-out outline-none data-[state=closed]:animate-out data-[state=closed]:duration-200 data-[state=open]:animate-in data-[state=open]:duration-300',
          variant === 'floating' && 'overflow-hidden rounded-xl border',
          // With a SheetBody only that part scrolls and the footer is pinned below a hairline.
          // Without one the parts keep their gap and a tall sheet is the caller's to scroll.
          'has-[[data-slot=sheet-body]]:gap-0 has-[[data-slot=sheet-body]]:[&_[data-slot=sheet-footer]]:border-t',
          showCloseButton && '[&_[data-slot=sheet-header]]:pr-14',
          sheetSideClassName[variant][side],
          (side === 'right' || side === 'left') && sheetSizeClassName[size],
          className,
        )}
        {...props}
      >
        {returnFocus.recorder}
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            className={cn(
              // Centred on the first title line of the `p-5` header, like the dialog's.
              'absolute top-4 right-4 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none',
              focusRingClassName,
            )}
          >
            <XIcon className="size-4" aria-hidden />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn('flex flex-col gap-1.5 p-5', className)}
      {...props}
    />
  );
}

/**
 * The scrolling part of a sheet, between `SheetHeader` and `SheetFooter`, so the title and the
 * actions stay in view.
 */
function SheetBody({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-body"
      // The top padding, taken back by the margin, keeps the focus ring of a first control from
      // being clipped by the scroll container.
      className={cn('-mt-1 min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5', className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn('mt-auto flex flex-col gap-2 p-5 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(overlayTitleClassName, 'text-foreground', className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetBody,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};
export type { SheetContentProps, SheetSize, SheetVariant };
