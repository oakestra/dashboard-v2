import { cn, focusRingClassName, useDocumentTitle } from '@oakestra/ui';
import type { ReactNode } from 'react';

/** The quiet links of the auth pages ("Forgot password?", "Back to login"), all alike. */
export const authLinkClassName = cn(
  'text-muted-foreground hover:text-foreground rounded-sm underline-offset-4 transition-colors hover:underline',
  focusRingClassName,
);

export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  useDocumentTitle(title);
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl leading-8 font-semibold tracking-tight">{title}</h1>
        {description ? <p className="text-muted-foreground text-sm">{description}</p> : null}
      </div>
      {children}
    </div>
  );
}
