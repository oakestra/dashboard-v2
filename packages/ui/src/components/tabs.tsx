import { createContext, useContext } from 'react';
import type * as React from 'react';
import { focusRingClassName, focusRingInsetClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { Tabs as TabsPrimitive } from 'radix-ui';

/**
 * `underline` switches between views of one thing below a page or section header. `segmented` is a
 * compact pill for switching the mode of one region (chat or completion), where an underline
 * would read as page navigation.
 */
type TabsVariant = 'underline' | 'segmented';

// The list decides the look, the triggers follow it.
const TabsVariantContext = createContext<TabsVariant>('underline');

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn('flex flex-col gap-2', className)}
      {...props}
    />
  );
}

interface TabsListProps extends React.ComponentProps<typeof TabsPrimitive.List> {
  variant?: TabsVariant;
}

function TabsList({ className, variant = 'underline', ...props }: TabsListProps) {
  return (
    <TabsVariantContext.Provider value={variant}>
      <TabsPrimitive.List
        data-slot="tabs-list"
        data-variant={variant}
        className={cn(
          'flex items-center text-muted-foreground',
          // overflow-x-auto makes the browser compute overflow-y: auto as well, and the triggers'
          // -mb-px underline overhangs the list by one pixel, so without overflow-y-hidden every
          // tab bar scrolls vertically by that pixel.
          variant === 'underline' && 'w-full gap-1 overflow-x-auto overflow-y-hidden border-b',
          variant === 'segmented' && 'h-9 w-fit gap-0.5 rounded-lg bg-muted p-0.5',
          className,
        )}
        {...props}
      />
    </TabsVariantContext.Provider>
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const variant = useContext(TabsVariantContext);
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "inline-flex items-center justify-center gap-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        // The underline list scrolls sideways and would clip a ring drawn outside the trigger.
        variant === 'underline' && [
          focusRingInsetClassName,
          '-mb-px h-9 rounded-t-md border-b-2 border-transparent px-2.5 data-[state=active]:border-primary',
        ],
        variant === 'segmented' && [
          focusRingClassName,
          'h-8 rounded-md px-3 data-[state=active]:bg-background data-[state=active]:shadow-xs dark:data-[state=active]:bg-input/50',
        ],
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('flex-1 outline-none', className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
export type { TabsListProps, TabsVariant };
