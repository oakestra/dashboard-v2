import { CircleCheckIcon, InfoIcon, Loader2Icon, TriangleAlertIcon } from 'lucide-react';
import type * as React from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { cn } from '../lib/utils';

/** Above a `SaveBar`, which publishes its height, so a toast never covers the save button. */
const aboveSaveBar = (margin: string) => ({
  bottom: `calc(var(--oak-bottom-bar, 0px) + ${margin})`,
});

/**
 * Host only: the dashboard renders one, and a second would show every toast twice. The theme is
 * passed in because the host owns it.
 */
const Toaster = ({ theme = 'system', toastOptions, ...props }: ToasterProps) => {
  return (
    <Sonner
      theme={theme}
      className="toaster group"
      // Sonner's own margins, 24px and 16px on a phone.
      offset={aboveSaveBar('1.5rem')}
      mobileOffset={aboveSaveBar('1rem')}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        // The glyph of an error alert, so a failure reads alike in a toast and on the page.
        error: <TriangleAlertIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      // A floating surface like popovers and menus: popover colours, hairline, the radius of
      // rounded-lg (--radius) and shadow-md. Sonner's own stylesheet is unlayered and beats
      // utilities, hence the `!`.
      toastOptions={{
        ...toastOptions,
        classNames: {
          ...toastOptions?.classNames,
          toast: cn('shadow-md!', toastOptions?.classNames?.toast),
        },
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
export { toast } from 'sonner';
export type { ToasterProps } from 'sonner';
