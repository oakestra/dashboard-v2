import { Button, CrashState, ForbiddenState, NotFoundState, PageLink } from '@oakestra/ui';
import { RotateCwIcon } from 'lucide-react';
import { isRouteErrorResponse, useRouteError } from 'react-router';

import { describeError } from '../../core/api/errors';

const START = { href: '/', label: 'Back to start' };

export function RouteErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error)) {
    const detail = typeof error.data === 'string' && error.data ? error.data : error.statusText;
    if (error.status === 403)
      return <ForbiddenPage message={detail || 'You cannot view this page.'} />;
    if (error.status === 404) {
      return (
        <NotFoundState standalone role="alert" data-testid="route-error" back={START}>
          {detail || 'This page does not exist.'}
        </NotFoundState>
      );
    }
    return <Crashed message={`${error.status} ${detail}`} />;
  }
  return <Crashed message={describeError(error)} />;
}

/**
 * The 403 page of `requireRole`, for places that deny access while rendering instead of in a
 * loader: role-restricted addon routes, which the data router never sees.
 */
export function ForbiddenPage({ message }: { message: string }) {
  return (
    <ForbiddenState
      standalone
      role="alert"
      data-testid="route-error"
      actions={
        <Button asChild>
          <PageLink href={START.href}>{START.label}</PageLink>
        </Button>
      }
    >
      {message}
    </ForbiddenState>
  );
}

function Crashed({ message }: { message: string }) {
  return (
    <CrashState
      standalone
      data-testid="route-error"
      title="Something went wrong"
      actions={
        <>
          {/* A loader or render error: only loading the page again runs it once more. */}
          <Button onClick={() => window.location.reload()}>
            <RotateCwIcon aria-hidden />
            Reload page
          </Button>
          <Button asChild variant="outline">
            <PageLink href={START.href}>{START.label}</PageLink>
          </Button>
        </>
      }
    >
      {message}
    </CrashState>
  );
}
