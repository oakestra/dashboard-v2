import { Button, CrashState, ForbiddenState, NotFoundState, PageLink } from '@oakestra/ui';
import { RotateCwIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router';

import { describeError } from '../../core/api/errors';
import { BACK_TO_START, GoBackButton } from './NotFoundPage';
import { StandaloneFrame } from './StandaloneFrame';

// Inside the frame the logo sits right above the message, so the message's own top space shrinks.
const IN_FRAME = 'pt-8 pb-0';

/**
 * The error element of a route. `fullscreen` is for the layout routes: their error replaces the
 * sidebar and header too, so the message gets the window to itself, framed like the config error.
 */
export function RouteErrorPage({ fullscreen = false }: { fullscreen?: boolean }) {
  const message = <RouteErrorMessage className={fullscreen ? IN_FRAME : undefined} />;
  return fullscreen ? <StandaloneFrame>{message}</StandaloneFrame> : message;
}

function RouteErrorMessage({ className }: { className?: string }): ReactNode {
  const error = useRouteError();
  if (isRouteErrorResponse(error)) {
    const detail = typeof error.data === 'string' && error.data ? error.data : error.statusText;
    if (error.status === 403)
      return (
        <ForbiddenPage message={detail || 'You cannot view this page.'} className={className} />
      );
    if (error.status === 404) {
      return (
        <NotFoundState
          standalone
          role="alert"
          data-testid="route-error"
          code={404}
          back={BACK_TO_START}
          actions={<GoBackButton />}
          className={className}
        >
          {detail || 'This page does not exist.'}
        </NotFoundState>
      );
    }
    return <Crashed message={`${error.status} ${detail}`} className={className} />;
  }
  return <Crashed message={describeError(error)} className={className} />;
}

/**
 * The 403 page of `requireRole`, for places that deny access while rendering instead of in a
 * loader: role-restricted addon routes, which the data router never sees.
 */
export function ForbiddenPage({ message, className }: { message: string; className?: string }) {
  return (
    <ForbiddenState
      standalone
      role="alert"
      data-testid="route-error"
      className={className}
      actions={
        <Button asChild>
          <PageLink href={BACK_TO_START.href}>{BACK_TO_START.label}</PageLink>
        </Button>
      }
    >
      {message}
    </ForbiddenState>
  );
}

function Crashed({ message, className }: { message: string; className?: string }) {
  return (
    <CrashState
      standalone
      data-testid="route-error"
      title="Could not show this page"
      className={className}
      actions={
        <>
          {/* A loader or render error: only loading the page again runs it once more. */}
          <Button onClick={() => window.location.reload()}>
            <RotateCwIcon aria-hidden />
            Reload page
          </Button>
          <Button asChild variant="outline">
            <PageLink href={BACK_TO_START.href}>{BACK_TO_START.label}</PageLink>
          </Button>
        </>
      }
    >
      {message}
    </CrashState>
  );
}
