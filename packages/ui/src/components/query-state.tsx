import { TriangleAlertIcon } from 'lucide-react';
import type * as React from 'react';
import { Button } from './button';
import { ForbiddenState, NotFoundState, type BackLink } from './page-message';
import { QueryErrorAlert } from './query-error-alert';
import { BodySkeleton, SectionSkeleton, type SkeletonPreset } from './skeletons';

/**
 * The part of a TanStack Query result this component reads. `useQuery` results fit as they are;
 * the structural type keeps this package free of a query library.
 */
interface QueryLike<T> {
  status: 'pending' | 'error' | 'success';
  data: T | undefined;
  error: unknown;
  refetch: () => unknown;
  /** Shows a spinner on the retry button of the `staleNotice` while true. */
  isFetching?: boolean;
}

type DataOf<Q extends readonly QueryLike<unknown>[]> = {
  -readonly [K in keyof Q]: Q[K] extends QueryLike<infer T> ? T : never;
};

interface NotFoundOption {
  title: string;
  description?: React.ReactNode;
  back?: BackLink;
}

interface QueryStateOptions {
  /** `page`: the content below a page header. `section`: the content of one section or card. */
  scope?: 'page' | 'section';
  /** The shape of the placeholder shown while loading. */
  skeleton?: SkeletonPreset;
  /** A placeholder of your own, replacing the `skeleton` preset. */
  placeholder?: React.ReactNode;
  /** Says what could not be loaded: "Could not load the application". */
  errorTitle: string;
  /**
   * Turns "this one thing does not exist" into a not-found message with a way back: a 404, and
   * also a query that succeeded with `null` (a detail picked out of a cached list with `select`).
   * Without it a 404 is shown as any other error, which is right for lists.
   */
  notFound?: NotFoundOption;
  /** Defaults to an error whose `status` is 404, which is what `ApiError` carries. */
  isNotFound?: (error: unknown) => boolean;
  /**
   * Keeps loaded content on screen for every failed refetch, a 403 or 404 too. For pages with a
   * form, which would otherwise lose its draft. A refetch that succeeds with `null` still shows
   * `notFound`.
   */
  keepOnError?: boolean;
  /**
   * Shows a line above the content while a refetch failed and the data is the last known. Only
   * for queries with `meta.silent`; for any other the host already toasts the failure.
   */
  staleNotice?: boolean;
}

interface SingleQueryStateProps<T> extends QueryStateOptions {
  query: QueryLike<T>;
  children: (data: T) => React.ReactNode;
}

/** With `notFound`, missing data never reaches `children`. */
interface FoundQueryStateProps<T> extends QueryStateOptions {
  query: QueryLike<T>;
  notFound: NotFoundOption;
  children: (data: NonNullable<T>) => React.ReactNode;
}

interface MultiQueryStateProps<Q extends readonly QueryLike<unknown>[]> extends QueryStateOptions {
  /** All of them have to succeed; `children` gets their data in the same order. */
  queries: Q;
  children: (...data: DataOf<Q>) => React.ReactNode;
}

function statusOf(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? status : undefined;
}

function StaleNotice({ queries }: { queries: readonly QueryLike<unknown>[] }) {
  return (
    <div
      role="status"
      data-slot="stale-notice"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-warning/40 bg-card py-1 pr-1 pl-3 text-sm"
    >
      <TriangleAlertIcon aria-hidden className="size-4 shrink-0 text-warning" />
      <span className="min-w-0 flex-1">Could not refresh. Showing the last known data.</span>
      <Button
        variant="ghost"
        size="sm"
        pending={queries.some((query) => query.isFetching)}
        onClick={() => {
          for (const query of queries) void query.refetch();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

/**
 * Renders the loading, error, forbidden and not-found states of one or more queries, and
 * `children` once every query has data. A failed refetch leaves the content on screen, unless it
 * is a 403 or, with `notFound`, a 404. Put it below the page header (or inside a section), so the
 * title stays where it is while the state changes.
 */
function QueryState<T>(props: FoundQueryStateProps<T>): React.ReactNode;
function QueryState<T>(props: SingleQueryStateProps<T>): React.ReactNode;
function QueryState<const Q extends readonly QueryLike<unknown>[]>(
  props: MultiQueryStateProps<Q>,
): React.ReactNode;
function QueryState(
  props: QueryStateOptions &
    (
      | { query: QueryLike<unknown>; children: (data: unknown) => React.ReactNode }
      | {
          queries: readonly QueryLike<unknown>[];
          children: (...data: unknown[]) => React.ReactNode;
        }
    ),
): React.ReactNode {
  const {
    scope = 'page',
    skeleton,
    placeholder,
    errorTitle,
    notFound,
    isNotFound = (error) => statusOf(error) === 404,
    keepOnError = false,
    staleNotice = false,
  } = props;
  const queries = 'query' in props ? [props.query] : props.queries;

  const missingView = notFound ? (
    <NotFoundState title={notFound.title} back={notFound.back}>
      {notFound.description}
    </NotFoundState>
  ) : null;

  // A failed refetch also sets `error`, but keeps the data of the last success.
  const errored = queries.filter((query) => query.status === 'error');
  const failed = errored.filter((query) => query.data === undefined);
  for (const { error } of keepOnError ? failed : errored) {
    if (missingView && isNotFound(error)) return missingView;
    // Retrying cannot grant access, so a 403 gets no button.
    if (statusOf(error) === 403) return <ForbiddenState />;
  }
  if (failed.length > 0) {
    return (
      <QueryErrorAlert
        title={errorTitle}
        error={failed[0]?.error}
        onRetry={() => {
          for (const query of failed) void query.refetch();
        }}
      />
    );
  }

  if (queries.some((query) => query.status === 'pending')) {
    if (placeholder !== undefined) return placeholder;
    return scope === 'section' && skeleton === undefined ? (
      <SectionSkeleton />
    ) : (
      <BodySkeleton preset={skeleton ?? 'detail'} />
    );
  }

  const data = queries.map((query) => query.data);
  if (missingView && 'query' in props && (data[0] === null || data[0] === undefined)) {
    return missingView;
  }
  // The same tree with and without the notice, so the content does not remount when it appears.
  return (
    <>
      {staleNotice && errored.length > 0 ? <StaleNotice queries={errored} /> : null}
      {(props.children as (...data: unknown[]) => React.ReactNode)(...data)}
    </>
  );
}

export { QueryState };
export type {
  FoundQueryStateProps,
  MultiQueryStateProps,
  NotFoundOption,
  QueryLike,
  QueryStateOptions,
  SingleQueryStateProps,
};
