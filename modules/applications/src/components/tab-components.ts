import type { SlotTabsComponents } from '@oakestra/dashboard-sdk';
import { cn, SourceTag, Tabs, TabsContent, TabsList, TabsTrigger } from '@oakestra/ui';
import { createElement, type ComponentProps } from 'react';

// `Tabs` keeps its panel 8px below the bar, which suits tabs inside a card. These tabs split a
// whole page, so the panel starts at the page's 16px rhythm instead.
function PageTabs({ className, ...props }: ComponentProps<typeof Tabs>) {
  return createElement(Tabs, { ...props, className: cn('gap-4', className) });
}

export const TAB_COMPONENTS: SlotTabsComponents = {
  Tabs: PageTabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  SourceTag,
};
