import { LockIcon, SearchXIcon, TriangleAlertIcon } from 'lucide-react';
import type * as React from 'react';
import { useHeadingLevel } from '../lib/heading-level';
import { focusRingClassName } from '../lib/recipes';
import { cn } from '../lib/utils';
import { Button } from './button';
import { PageLink, useDocumentTitle } from './page-chrome';

interface PageMessageProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  icon?: React.ReactNode;
  /** HTTP status or similar, shown next to the title when it tells the reader something. */
  code?: string | number;
  title: React.ReactNode;
  /** Technical detail (an error text), shown collapsed below the message. */
  detail?: React.ReactNode;
  actions?: React.ReactNode;
  tone?: 'neutral' | 'destructive';
  /**
   * The message is all there is on screen (a route's 404, a crashed page), so its title is the
   * h1. Otherwise the title takes the next level below the surrounding page or section.
   */
  standalone?: boolean;
}

/**
 * What a page shows when it cannot show its content: not found, forbidden, failed. One layout and
 * one voice for the shell's own pages and for addons.
 */
function PageMessage({
  icon,
  code,
  title,
  detail,
  actions,
  tone = 'neutral',
  standalone = false,
  className,
  children,
  ...props
}: PageMessageProps) {
  const level = useHeadingLevel(standalone ? 1 : undefined, 2);
  const Heading = `h${level}` as const;
  // Inside a page the browser tab keeps the page's own title.
  useDocumentTitle(standalone && typeof title === 'string' ? title : undefined);
  return (
    <div data-slot="page-message" className={cn('py-10', className)} {...props}>
      <div className="w-full max-w-xl">
        <div className="flex items-center gap-2">
          {icon ? (
            <span
              aria-hidden
              className={cn(
                // Sized to the title it sits next to.
                standalone ? 'shrink-0 [&_svg]:size-5' : 'shrink-0 [&_svg]:size-4',
                tone === 'destructive' ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {icon}
            </span>
          ) : null}
          <Heading
            className={cn(
              'text-balance',
              standalone
                ? 'text-2xl leading-8 font-semibold tracking-tight'
                : 'text-base leading-6 font-semibold',
            )}
          >
            {title}
          </Heading>
          {code !== undefined ? (
            <span className="text-sm text-muted-foreground tabular-nums">{code}</span>
          ) : null}
        </div>
        {children ? (
          <div className="mt-2 text-sm text-pretty break-words text-muted-foreground">
            {children}
          </div>
        ) : null}
        {detail ? (
          <details className="mt-3 text-sm text-muted-foreground">
            <summary
              className={cn(
                'w-fit cursor-pointer rounded-sm transition-colors select-none hover:text-foreground',
                focusRingClassName,
              )}
            >
              Error details
            </summary>
            <pre className="mt-2 font-mono text-xs break-words whitespace-pre-wrap">{detail}</pre>
          </details>
        ) : null}
        {actions ? <div className="mt-4 flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

interface BackLink {
  href: string;
  label: string;
}

interface NotFoundStateProps extends Omit<PageMessageProps, 'title' | 'icon' | 'tone'> {
  title?: React.ReactNode;
  /** Where to go instead, usually the list the missing thing belonged to. */
  back?: BackLink;
}

/** The thing this page is about does not exist (any more). */
function NotFoundState({
  title = 'Page not found',
  back,
  actions,
  children,
  ...props
}: NotFoundStateProps) {
  return (
    <PageMessage
      data-slot="not-found-state"
      icon={<SearchXIcon />}
      title={title}
      actions={
        back || actions ? (
          <>
            {back ? (
              <Button asChild>
                <PageLink href={back.href}>{back.label}</PageLink>
              </Button>
            ) : null}
            {actions}
          </>
        ) : undefined
      }
      {...props}
    >
      {children}
    </PageMessage>
  );
}

interface ForbiddenStateProps extends Omit<PageMessageProps, 'title' | 'icon' | 'tone'> {
  title?: React.ReactNode;
}

/** The user is signed in but may not see this page or section. Nothing to retry. */
function ForbiddenState({
  title = 'Access denied',
  children = 'Your account does not have access to this.',
  ...props
}: ForbiddenStateProps) {
  return (
    <PageMessage data-slot="forbidden-state" icon={<LockIcon />} title={title} {...props}>
      {children}
    </PageMessage>
  );
}

interface CrashStateProps extends Omit<PageMessageProps, 'title' | 'icon' | 'tone'> {
  title?: React.ReactNode;
}

/** Rendering failed. Pair it with "Try again" (reset in place) or "Reload page" in `actions`. */
function CrashState({ title = 'This page failed to render', ...props }: CrashStateProps) {
  return (
    <PageMessage
      data-slot="crash-state"
      role="alert"
      icon={<TriangleAlertIcon />}
      tone="destructive"
      title={title}
      {...props}
    />
  );
}

export { CrashState, ForbiddenState, NotFoundState, PageMessage };
export type {
  BackLink,
  CrashStateProps,
  ForbiddenStateProps,
  NotFoundStateProps,
  PageMessageProps,
};
