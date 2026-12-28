import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  cn,
} from '@oakestra/ui';
import { ChevronLeftIcon, EllipsisIcon } from 'lucide-react';
import { Fragment } from 'react';
import { Link, useMatches } from 'react-router';

import { isAddonPageMatch, useAddonCrumbs } from '../../core/addons/addon-crumbs';
import { crumbOf, type Crumb } from '../../core/router/route-handle';

/**
 * One crumb per matched route that declares `handle.crumb`, with the addon page route expanded
 * into the addon's own trail. The last one is the current page.
 */
export function Breadcrumbs() {
  const matches = useMatches();
  const addonMatch = matches.find(isAddonPageMatch);
  const addonCrumbs = useAddonCrumbs(addonMatch);
  const crumbs = matches.flatMap((match): Crumb[] => {
    if (match === addonMatch) return addonCrumbs;
    const label = crumbOf(match);
    return label ? [{ id: match.id, label, to: match.pathname }] : [];
  });
  if (crumbs.length === 0) return null;
  const parent = crumbs.at(-2);
  // Both forms of a long trail are rendered and the width of the header picks one: a menu for
  // everything between the first crumb and the current page, or the crumbs themselves.
  const collapsible = crumbs.length > 3 ? crumbs.slice(1, -1) : [];

  return (
    <Breadcrumb data-testid="breadcrumbs" className="min-w-0">
      <BreadcrumbList className="flex-nowrap sm:gap-2">
        {/* A narrow header only has room for the current page, so this is the way back up. */}
        {parent ? (
          <BreadcrumbItem className="@2xl/header:hidden">
            <BreadcrumbLink asChild>
              <Link to={parent.to} aria-label="Back one level" className="-ml-1 p-1">
                <ChevronLeftIcon aria-hidden className="size-4" />
              </Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
        ) : null}
        {crumbs.map((crumb, index) => {
          const current = index === crumbs.length - 1;
          const shown = collapsible.includes(crumb)
            ? 'hidden @4xl/header:inline-flex'
            : 'hidden @2xl/header:inline-flex';
          // Truncated crumbs keep their full text in a tooltip. Addon crumbs that render an element
          // name themselves and get none.
          const title = typeof crumb.label === 'string' ? crumb.label : undefined;
          return (
            <Fragment key={crumb.id}>
              {index === 1 && collapsible.length > 0 ? (
                <CollapsedCrumbs crumbs={collapsible} />
              ) : null}
              {index > 0 ? <BreadcrumbSeparator className={shown} /> : null}
              {/* When space runs out, the other crumbs shrink before the current page. */}
              <BreadcrumbItem className={cn('min-w-0', current ? '@2xl/header:shrink-0' : shown)}>
                {current ? (
                  <BreadcrumbPage
                    className="truncate font-medium @2xl/header:max-w-56 @4xl/header:max-w-80"
                    title={title}
                  >
                    {crumb.label}
                  </BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild className="max-w-48 truncate">
                    <Link to={crumb.to} title={title}>
                      {crumb.label}
                    </Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

function CollapsedCrumbs({ crumbs }: { crumbs: readonly Crumb[] }) {
  const shown = 'hidden @2xl/header:inline-flex @4xl/header:hidden';
  return (
    <>
      <BreadcrumbSeparator className={shown} />
      <BreadcrumbItem className={shown}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-xs" aria-label="Show the levels in between">
              <EllipsisIcon aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {crumbs.map((crumb) => (
              <DropdownMenuItem key={crumb.id} asChild>
                <Link to={crumb.to}>{crumb.label}</Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </BreadcrumbItem>
    </>
  );
}
