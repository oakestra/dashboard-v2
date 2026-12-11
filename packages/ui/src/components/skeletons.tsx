import type * as React from 'react';
import { cn } from '../lib/utils';
import { Skeleton } from './skeleton';

/** The shape of what is loading, so the placeholder resembles the page that replaces it. */
type SkeletonPreset = 'list' | 'detail' | 'form' | 'cards';

interface BodySkeletonProps extends React.ComponentProps<'div'> {
  preset?: SkeletonPreset;
}

function ListRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y rounded-lg border">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="size-8 shrink-0 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Placeholder for the content below a page header. Announced once as "Loading". */
function BodySkeleton({ preset = 'detail', className, ...props }: BodySkeletonProps) {
  return (
    <div
      data-slot="body-skeleton"
      role="status"
      className={cn('flex flex-col gap-6', className)}
      {...props}
    >
      <span className="sr-only">Loading</span>
      {preset === 'list' ? (
        <>
          <Skeleton className="h-9 w-64 max-w-full" />
          <ListRows />
        </>
      ) : null}
      {preset === 'detail' ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-20" />
            ))}
          </div>
          <Skeleton className="h-64 w-full" />
        </>
      ) : null}
      {preset === 'form' ? (
        <div className="flex max-w-form flex-col gap-6">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </div>
      ) : null}
      {preset === 'cards' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-40" />
          ))}
        </div>
      ) : null}
    </div>
  );
}

interface PageSkeletonProps extends React.ComponentProps<'div'> {
  preset?: SkeletonPreset;
}

/** Placeholder for a whole page, header included, while its code or first data loads. */
function PageSkeleton({ preset = 'detail', className, ...props }: PageSkeletonProps) {
  return (
    <div data-slot="page-skeleton" className={cn('flex flex-col gap-6', className)} {...props}>
      <div className="space-y-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <BodySkeleton preset={preset} />
    </div>
  );
}

interface SectionSkeletonProps extends React.ComponentProps<'div'> {
  /** Text lines to stand in for. */
  rows?: number;
}

/** Placeholder for the content of one section or card. */
function SectionSkeleton({ rows = 3, className, ...props }: SectionSkeletonProps) {
  return (
    <div
      data-slot="section-skeleton"
      role="status"
      className={cn('flex flex-col gap-3', className)}
      {...props}
    >
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className={cn('h-4', index === rows - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  );
}

export { BodySkeleton, PageSkeleton, SectionSkeleton };
export type { BodySkeletonProps, PageSkeletonProps, SectionSkeletonProps, SkeletonPreset };
