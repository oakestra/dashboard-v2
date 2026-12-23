# How a page is built

Read this page when you write the pages of an addon and want them to look and behave like the
rest of the dashboard without designing anything yourself. It goes through the building blocks of
`@oakestra/ui` in the order you need them: the page frame, loading and error states, lists,
status, numbers and charts, and then the data hooks of the SDK. Forms and settings pages have
their own page, [Forms and settings](forms.md); button labels and messages are in
[Words](wording.md). If you have not built an addon yet, start with the
[tutorial](README.md#tutorial-build-your-first-addon-ui). For the build setup and the Tailwind prefix see
[Packaging](packaging.md#styling), for every export of the SDK see the [reference](reference.md).

All samples are addon code. They use the example prefix `ex:` on every Tailwind class (yours is
the one in your `addon.css`) and import only from `@oakestra/dashboard-sdk`, `@oakestra/ui` and
its subpaths, so they run in the shell and in the SDK's test host alike. Most of the time you
need no classes at all: the components own their spacing.

## The page frame

Every route component renders one `Page`. It draws the header, spaces the content with one
vertical rhythm, and sets the browser tab title, so you never touch `document.title`.

```tsx
import { Button, Page, StatusBadge } from '@oakestra/ui';
import { PlusIcon } from 'lucide-react';

export function PoolPage() {
  return (
    <Page
      title="Edge pool"
      description="Clusters that share one scheduling policy."
      meta={<StatusBadge tone="success">Active</StatusBadge>}
      actions={
        <Button>
          <PlusIcon />
          Add cluster
        </Button>
      }
    >
      {/* sections go here */}
    </Page>
  );
}
```

What each prop is for:

- `title` is the heading and, when it is a string, the browser tab title. It is `undefined` while
  the data that names the page is loading.
- `description` is one sentence under the title.
- `meta` is one line below the title for status badges, ids and counts. Status goes here and
  never into the title, where it would become part of the page's accessible name.
- `actions` are the header buttons and menus. The primary action is the only `Button` with the
  default variant.
- `tabs` is a `TabNav` for pages that share one header (see below).
- `width` is `full` (the default, the whole panel), `readable` (long prose) or `form` (one create
  or edit form). The narrower two stay left-aligned, so the left edge does not move between pages.
- `fill` makes the page take the height left in the viewport and gives its last child that
  height, for chat or canvas pages that scroll inside themselves (see
  [below](#pages-that-fill-the-window)).
- `loading` and `fallbackTitle` are for detail pages, see
  [the next section](#loading-errors-and-missing-things).

Inside a page, group content with these pieces. Do not write your own margins between them.

| Component     | Use it for                                                                           |
| ------------- | ------------------------------------------------------------------------------------ |
| `PageSection` | A titled part of a page without a frame, around content that draws its own (a list). |
| `SectionCard` | A titled part of a page with a frame. `flush` lets a list run to the card's edges.   |
| `Subsection`  | A titled group inside a section or card, one heading level lower.                    |
| `CardGrid`    | Cards of equal weight side by side (`columns` 2 or 3).                               |
| `Stack`       | Children below each other with a standard gap (`xs`, `sm`, `md`, `lg`).              |
| `Inline`      | Children in a wrapping row (`align`, `justify`, `gap`, `nowrap`).                    |

Heading levels follow the nesting by themselves: the page owns the `h1`, a section takes `h2`, a
`Subsection` inside it `h3`.

```tsx
import { CardGrid, Inline, Page, PageSection, SectionCard, Stack } from '@oakestra/ui';

export function OverviewPage() {
  return (
    <Page title="Overview">
      <CardGrid columns={2}>
        <SectionCard title="Throughput">...</SectionCard>
        <SectionCard title="Latency">...</SectionCard>
      </CardGrid>
      <PageSection title="Recent runs" description="The last ten runs of any pool.">
        <Stack gap="sm">
          <Inline justify="between">...</Inline>
        </Stack>
      </PageSection>
    </Page>
  );
}
```

### Pages that share a header

When several routes are sibling pages of one topic ("Pools", "Policies", "History"), give each
its own URL and let every page render the same `tabs`. `TabNav` is for routes. For views of one
page that live in its state, use `Tabs` with `useTabParam` (see [Data](#data)).

```tsx
import { useAddonPath } from '@oakestra/dashboard-sdk';
import { Page, TabNav, TabNavLink } from '@oakestra/ui';

function PoolsTabs() {
  const addonPath = useAddonPath();
  return (
    <TabNav label="Pools sections">
      <TabNavLink href={addonPath()} end>
        Pools
      </TabNavLink>
      <TabNavLink href={addonPath('policies')}>Policies</TabNavLink>
    </TabNav>
  );
}

export function PoliciesPage() {
  return (
    <Page title="Pools" tabs={<PoolsTabs />}>
      ...
    </Page>
  );
}
```

The link of the page on screen marks itself with `aria-current`.

### Pages that fill the window

With `fill`, the last child of the page gets the height that is left below the header, whatever
else sits above it (an `Alert`, a notice of the dashboard). It does not grow with its content, so
put `overflow-y-auto` on the part that should scroll. When that part is nested, every flex element
between it and the page needs `min-h-0`:

```tsx
<Page title="Chat" fill>
  <div className="ex:flex ex:min-h-80 ex:flex-col ex:rounded-lg ex:border">
    <div className="ex:min-h-0 ex:flex-1 ex:overflow-y-auto">{messages}</div>
    <Composer />
  </div>
</Page>
```

`min-h-80` is for very short windows: the child stops shrinking there and the page scrolls. Set it on
the last child itself. You do not need a `max-h` calculated from the viewport or `contain-size`.
On a phone the page is at least 32rem tall. The example addon has such a page at
`/addons/example/full-height`.

## Loading, errors and missing things

Wrap the content of a page in `QueryState`, not the page. The header stays where it is while the
content changes from skeleton to data or to an error, so the page does not jump.

`QueryState` takes a TanStack Query result (or `queries` for several, which all have to succeed)
and calls `children` with the data once it has arrived:

- while loading it shows a skeleton; pick its shape with `skeleton` (`list`, `detail`, `form`,
  `cards`), or use `scope="section"` inside a card for a few text lines.
- on failure it shows an inline alert with a "Try again" button, titled by `errorTitle`. A 403 shows
  `ForbiddenState` instead, because retrying cannot help.
- with `notFound`, a missing record shows `NotFoundState` with a way back: a 404, and also a
  query that succeeded with `null` (see below). `children` then only ever receives the found value.

A refetch that fails later leaves the content on screen. Two props change what happens then:

- `keepOnError` is for pages that hold a form. A refetch that answers 404 or 403 otherwise replaces the
  content, and with it what the user typed. (A `select` that finds nothing any more and returns `null`
  still shows `notFound`.)
- `staleNotice` adds the line "Could not refresh. Showing the last known data." above the content. Use
  it for a polled query with `meta: { silent: true }`; for any other query the dashboard already shows
  a toast.

A detail page needs one more thing: the title comes from the data, so it is not known while
loading. Pass `loading` and a plain-text `fallbackTitle`, and the header shows a placeholder where
the title will be. `addons/demo-flops/src/pages/ProjectDetailPage.tsx` is the worked example; the
core of it:

```tsx
import { useAddonContext, useAddonPath } from '@oakestra/dashboard-sdk';
import { Page, QueryState, StatusBadge } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';

import { projectsQuery } from '../queries';

export function ProjectDetailPage() {
  const { projectId } = useParams();
  const { addonId } = useAddonContext();
  const addonPath = useAddonPath();
  // `null` for an id that is not in the list: the query worked, the project does not exist.
  const query = useQuery({
    ...projectsQuery(addonId),
    select: (projects) => projects.find((candidate) => candidate.id === projectId) ?? null,
  });
  const project = query.data;

  return (
    <Page
      title={project?.name}
      fallbackTitle="Project"
      loading={query.isPending}
      meta={project ? <StatusBadge tone="success">Running</StatusBadge> : null}
    >
      <QueryState
        query={query}
        errorTitle="Could not load the project"
        notFound={{
          title: 'Project not found',
          description: `There is no project "${projectId ?? ''}".`,
          back: { href: addonPath(), label: 'Back to projects' },
        }}
      >
        {(found) => <ProjectDetail project={found} />}
      </QueryState>
    </Page>
  );
}
```

`notFound` covers both ways a record can be missing: the backend answers 404 (a detail request),
or the query worked and `select` picked `null` out of a list, as above. Without `notFound` a 404 is
shown as any other error, which is right for lists.

The messages themselves are components you can also use directly:

| Component                                         | When                                                                             |
| ------------------------------------------------- | -------------------------------------------------------------------------------- |
| `NotFoundState`                                   | The thing the page is about does not exist (any more). `back` links to its list. |
| `ForbiddenState`                                  | The user is signed in but may not see this. Nothing to retry.                    |
| `CrashState`                                      | Rendering failed. Put "Try again" or "Reload page" in `actions`.                 |
| `QueryErrorAlert`                                 | A failed query inside your own layout, with `title`, `error` and `onRetry`.      |
| `BodySkeleton`, `PageSkeleton`, `SectionSkeleton` | A placeholder of your own where `QueryState` does not fit.                       |

The shell already catches a contribution that throws while rendering and shows its own message
with "Try again", so you rarely need `CrashState`. For what the messages should say see
[Words](wording.md).

## Collections

Show collections as lists of items, not as tables. `DataList` comes from
`@oakestra/ui/data-table`. It owns search, sorting, paging, the loading skeleton and the empty
states; you say how one row looks with an `Item`.

```tsx
import { useAddonPath } from '@oakestra/dashboard-sdk';
import {
  Button,
  EmptyState,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
  StatusBadge,
  stretchedLinkClassName,
} from '@oakestra/ui';
import { DataList } from '@oakestra/ui/data-table';
import { PlusIcon, ServerIcon } from 'lucide-react';
import { Link } from 'react-router';

import type { Pool } from '../data';

// Module scope: these feed the row model and must keep their identity.
const searchValue = (pool: Pool) => `${pool.name} ${pool.region}`;
const sortOptions = [
  { value: 'name', label: 'Name', sortValue: (pool: Pool) => pool.name },
  { value: 'size', label: 'Largest first', sortValue: (pool: Pool) => pool.clusters, desc: true },
] as const;

export function PoolList({ pools, loading }: { pools: Pool[] | undefined; loading: boolean }) {
  const addonPath = useAddonPath();
  return (
    <DataList
      label="Pools"
      noun="pool"
      data={pools}
      loading={loading}
      getRowId={(pool) => pool.id}
      searchValue={searchValue}
      searchPlaceholder="Search pools"
      sortOptions={sortOptions}
      emptyState={
        <EmptyState
          icon={<ServerIcon />}
          title="No pools yet"
          description="Pools group clusters that share a scheduling policy."
          actions={
            <Button>
              <PlusIcon />
              Create pool
            </Button>
          }
        />
      }
      renderItem={(pool) => (
        <Item>
          <ItemContent>
            <ItemTitle>
              <Link to={addonPath('pools', pool.id)} className={stretchedLinkClassName}>
                {pool.name}
              </Link>
            </ItemTitle>
            <ItemDescription>{pool.region}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <StatusBadge tone="success">Active</StatusBadge>
          </ItemActions>
        </Item>
      )}
    />
  );
}
```

Things to know:

- `layout="grid"` lays out separate cards instead of one joined list; `renderItem` then returns a
  `Card`.
- An item that opens a page gets `stretchedLinkClassName` on its main link. Other controls in the
  same item need `relative z-10` (with your prefix: `ex:relative ex:z-10`) to stay clickable.
- `searchValue`, `sortOptions` and `pageSizeOptions` belong at module scope. A new array on every
  render makes the table rebuild its rows.
- A row that changes its layout with the width uses container queries, not breakpoints of the window,
  because the sidebar takes part of the window: put `ex:@container/pools` on an element around the
  list and write `ex:@2xl/pools:flex-row` in the row.
- `emptyState` is for "there is nothing yet", `noResultsState` for "the search or the filters matched
  nothing". The default for the second is already right. If you filter the rows yourself or in the
  backend, set `filtered`, or the list takes the missing rows for "nothing yet".
- Search, sort and paging are uncontrolled. To keep them in the URL, spread the result of
  [`useListParams`](reference.md#hooks-and-helpers) into the list. A list keeps its page when its data
  changes, so if you filter the rows yourself without that hook, control `pagination` and go back to
  the first page with the filter.

Use `EmptyState` on its own wherever a section has nothing to show. It always says what will
appear and how to add the first one.

### Opening one item

There are three ways to show the details of one thing. Which one depends on what the thing is:

| Use              | When                                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| A page           | The default. Anything people come back to, share a link to or watch while it changes; anything with sections of its own, a log or a form. |
| A `Sheet`        | A quick look at a row that has no page of its own: a few facts and at most two actions, read and closed again without leaving the list.   |
| `InspectorPanel` | The selection inside a canvas (a `FlowGraph`, a map), where the surroundings must stay visible and usable. It does not block the page.    |

A page is a route (`path: ':runId'` below the list's route) with a crumb, a `Page` and a
`QueryState` with `notFound`, so the link works for someone who was never on the list. The list's
main link opens it; Back returns to the list where it was scrolled.

A sheet is modal: the list behind it is dimmed and cannot be used. That suits a glance, but not a
record somebody works in. If you use one:

- Keep the open item in a search param (`useSearchParam('run')`), so the link can be shared, Back
  closes the sheet and a reload keeps it.
- Put the content in `SheetBody`, the part that scrolls. The title stays on top and the actions in
  `SheetFooter` stay at the bottom.
- Never open a dialog or a second sheet from it. The exception is the `ConfirmDialog` of a
  destructive action.
- When the content gets sections with headings, needs more width than `size="lg"`, or shows
  something that is still running, make it a page.

```tsx
import { useSearchParam } from '@oakestra/dashboard-sdk';
import {
  Button,
  Fact,
  FactList,
  RelativeTime,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@oakestra/ui';

function WorkerSheet({ workers }: { workers: Worker[] }) {
  const [openId, setOpenId] = useSearchParam('worker', '');
  const worker = workers.find((w) => w.id === openId);
  return (
    <Sheet open={worker !== undefined} onOpenChange={(open) => !open && setOpenId('')}>
      <SheetContent size="md">
        {worker ? (
          <>
            <SheetHeader>
              <SheetTitle>{worker.name}</SheetTitle>
              <SheetDescription>Worker of pool {worker.pool}.</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <FactList layout="columns">
                <Fact label="Address">{worker.address}</Fact>
                <Fact label="Last seen">
                  <RelativeTime value={worker.seenAt} />
                </Fact>
              </FactList>
            </SheetBody>
            <SheetFooter>
              <Button variant="outline">Drain worker</Button>
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
```

### Filtering by a category

For a handful of exclusive filters ("All", "Running", "Failed") use `FilterChips` in the
`toolbar` of the list. `null` is "All", and chips can carry a count.

```tsx
import { useListParams } from '@oakestra/dashboard-sdk';
import { FilterChips } from '@oakestra/ui';
import { DataList } from '@oakestra/ui/data-table';

function Jobs({ jobs }: { jobs: Job[] }) {
  const { filters, dataList } = useListParams({ filters: ['state'] });
  const state = filters.state.value;
  return (
    <DataList
      {...dataList}
      data={state ? jobs.filter((job) => job.state === state) : jobs}
      getRowId={(job) => job.id}
      renderItem={(job) => <JobItem job={job} />}
      toolbar={
        <FilterChips
          label="Filter by state"
          options={[
            { value: 'running', label: 'Running' },
            { value: 'failed', label: 'Failed' },
          ]}
          {...filters.state}
        />
      }
    />
  );
}
```

`useListParams` goes back to the first page when a filter changes. Its `dataList` also tells the list
that a filter is set, so a filter without matches shows "No results" with "Clear filters". If you
keep the filter in your own state instead, control `pagination` and reset it yourself, and pass
`filtered` and `onClearFilters`.

### Loading more

When the backend hands out the rows in batches, pass `more`. The list then shows every loaded row, how
many there are and a "Load more" button instead of the pager:

```tsx
import { useAddonClient, useAddonQueryKey, useListParams } from '@oakestra/dashboard-sdk';
import { OptionSelect, QueryState } from '@oakestra/ui';
import { DataList } from '@oakestra/ui/data-table';
import { useInfiniteQuery } from '@tanstack/react-query';

function JobHistory() {
  const client = useAddonClient();
  const addonKey = useAddonQueryKey();
  const { filters, dataList } = useListParams({ filters: ['result'] });
  const result = filters.result.value;
  const jobs = useInfiniteQuery({
    queryKey: addonKey('jobs', { result }),
    queryFn: ({ pageParam, signal }) =>
      client.get('/jobs', { query: { result, cursor: pageParam }, schema: jobPageSchema, signal }),
    initialPageParam: '',
    getNextPageParam: (page) => page.next_cursor,
  });

  return (
    <QueryState query={jobs} skeleton="list" errorTitle="Could not load the jobs">
      {({ pages }) => (
        <DataList
          {...dataList}
          label="Jobs"
          noun="job"
          data={pages.flatMap((page) => page.items)}
          getRowId={(job) => job.id}
          renderItem={(job) => <JobItem job={job} />}
          hideSearch
          more={{
            hasMore: jobs.hasNextPage,
            pending: jobs.isFetchingNextPage,
            onLoadMore: () => void jobs.fetchNextPage(),
          }}
          toolbar={
            <OptionSelect
              label="Filter by result"
              options={RESULTS}
              emptyOption={{ label: 'All results' }}
              value={result ?? ''}
              onValueChange={(value) => filters.result.onValueChange(value || null)}
            />
          }
        />
      )}
    </QueryState>
  );
}
```

The search box and `sortOptions` only see the loaded rows. Leave both out, or say so in
`searchPlaceholder` ("Search loaded jobs"), and let the backend sort.

### Search without a list

A page that has no `DataList` but wants a search box (a card of long text, a tree) uses
`CollectionSearch` with `useSearchText`. The hook keeps the typed text in the box while the value
lives in the URL, so fast typing is not overwritten by a slow route update.

```tsx
import { useSearchParam } from '@oakestra/dashboard-sdk';
import { CollectionSearch, useSearchText } from '@oakestra/ui';

function LogSearch() {
  const [query, setQuery] = useSearchParam('q', '');
  const [text, setText] = useSearchText(query, setQuery);
  return (
    <CollectionSearch label="logs" placeholder="Search logs" value={text} onValueChange={setText} />
  );
}
```

## First run

An addon that needs some setup before it does anything shows the steps on its first page, above
the content or in its place. `StepList` and `Step` draw them:

```tsx
import { usePreference } from '@oakestra/dashboard-sdk';
import { Button, SectionCard, Step, StepList } from '@oakestra/ui';

export function Setup({ steps }: { steps: SetupStep[] }) {
  const [hidden, setHidden] = usePreference('setup.hidden', false);
  const done = steps.filter((step) => step.status === 'done').length;
  if (hidden || done === steps.length) return null;
  return (
    <SectionCard
      title="Set up the runner"
      actions={
        <Button variant="ghost" size="sm" onClick={() => setHidden(true)}>
          Hide
        </Button>
      }
    >
      <StepList label="Setup steps" done={done} total={steps.length}>
        {steps.map((step) => (
          <Step
            key={step.id}
            status={step.status}
            title={step.title}
            description={step.detail}
            action={step.status === 'done' ? undefined : <StepAction step={step} />}
          />
        ))}
      </StepList>
    </SectionCard>
  );
}
```

- Let the backend say what is done, so everybody sees the same state and a step that breaks later
  shows as `failed`. `blocked` is a step that waits for another one.
- Keep it to a few steps, each with one action. Mark a step people can skip with `optional` and
  leave it out of `done` and `total`.
- With `open` and `onOpenChange` a step folds up to its title. Open the first one that is not done.
- Remove the list when everything is done. Hiding it earlier is a personal choice, so it goes in
  `usePreference`.
- People who may not do a step still see it, without the action.

## Status

A status is a meaning, not a backend word and not a colour. The tones are:

| Tone          | Meaning                                    | Examples                        |
| ------------- | ------------------------------------------ | ------------------------------- |
| `success`     | Healthy, nothing to do.                    | Running, active                 |
| `warning`     | Works but degraded, or needs attention.    | Partially active, high usage    |
| `info`        | In progress or waiting on the system.      | Installing, scheduled           |
| `destructive` | Failed, someone has to act.                | Failed, dead                    |
| `neutral`     | No judgement: stopped on purpose, unknown. | Disabled, not deployed, unknown |

`StatusBadge` is the label (a glyph plus text), `StatusDot` the bare glyph for dense lists next to
your own text. Each tone has its own shape, so status never depends on colour alone. Pass
`pulse` while a state is actively changing, and `stale` for a last-known state without a recent
report.

Map the backend's states onto tones in one place, with `createToneMap`, and turn them into words
with `humanizeState`. An unknown state falls back to `neutral` ("Unknown" for a missing one), so a
new backend state never breaks the page.

```tsx
import { StatusBadge, createToneMap, humanizeState } from '@oakestra/ui';

const toneOf = createToneMap({
  RUNNING: 'success',
  DEGRADED: 'warning',
  SYNCING: 'info',
  FAILED: 'destructive',
});

export function PoolStatus({ state }: { state: string }) {
  return (
    <StatusBadge tone={toneOf(state)} pulse={state === 'SYNCING'}>
      {humanizeState(state)}
    </StatusBadge>
  );
}
```

`humanizeState('NO_WORKER_CAPACITY')` is "No worker capacity". If a state needs a better word,
keep a label table next to the tone map instead of showing the constant.

## Facts and numbers

### Key figures

`StatCard` is a tile with a label, a value and an optional hint. Put related tiles in one
`StatGroup`. Only abnormal values take a colour: `tone="destructive"` or `"warning"` colours the
value, `neutral` mutes it and the other tones leave it alone. Give a tile `loading` while its query is pending, so the layout is
already in place.

```tsx
import { StatCard, StatGroup, formatCount } from '@oakestra/ui';

<StatGroup>
  <StatCard label="Runs today" value={formatCount(runs.data?.total)} loading={runs.isPending} />
  <StatCard
    label="Failed"
    value={runs.data?.failed ?? '-'}
    tone={runs.data?.failed ? 'destructive' : undefined}
    hint="Last 24 hours"
    loading={runs.isPending}
  />
</StatGroup>;
```

### Details of one thing

`FactList` with `Fact` is the label and value list. A `Fact` with no value leaves its row out, so
you do not need to guard optional fields. Choose the layout by where it sits:

| `layout`  | Use it                                                                      |
| --------- | --------------------------------------------------------------------------- |
| `rows`    | Default. Label and value side by side, label column as wide as the longest. |
| `columns` | The same with a fixed label width (`labelWidth`), so stacked lists align.   |
| `grid`    | Two to four columns, label above value, for a card of many facts.           |
| `inline`  | One wrapping line of pairs, for a page header's `meta`.                     |

```tsx
import {
  Fact,
  FactList,
  InlineCode,
  RelativeTime,
  SectionCard,
  formatDuration,
} from '@oakestra/ui';

<SectionCard title="Details">
  <FactList layout="columns">
    <Fact label="Pool">{pool.name}</Fact>
    <Fact label="ID">
      <InlineCode>{pool.id}</InlineCode>
    </Fact>
    <Fact label="Last sync">
      <RelativeTime value={pool.syncedAt} />
    </Fact>
    <Fact label="Sync took">{formatDuration(pool.syncMs)}</Fact>
  </FactList>
</SectionCard>;
```

### Times, counts and sizes

Never print a raw number or timestamp. The format helpers give every addon the same wording:

- `RelativeTime` renders "5 minutes ago" with the exact time as a tooltip and keeps itself up to date.
  `fallback` is shown for a missing value (default "-").
- `formatCount(1234)` is "1.2K", `formatDuration(200000)` is "3 min 20 s", `formatBytes`,
  `formatMegabytes`, `formatPercent`, `plural(2, 'pool')`, `formatDate`, `formatDateTime` and
  `formatAge` cover the rest. A missing value comes out as "-".
- For a duration that is still running, `useNow(1_000)` is a clock. Every tick renders the component, so
  give it one of its own: `<>{formatDuration(useNow(1_000) - startedAt)}</>`.
- Numbers in tables and tiles use tabular figures (`ex:tabular-nums`) so columns line up.

### Usage against a limit

`Meter` shows how much of a limit is used, `Progress` how far some work is. Set the `tone` of a
`Meter` yourself, and only once the value needs attention:

```tsx
import { Meter, formatCount } from '@oakestra/ui';

<Meter
  label="Tokens this month"
  value={used}
  max={limit}
  valueText={`${formatCount(used)} of ${formatCount(limit)}`}
  tone={used >= limit ? 'destructive' : used >= limit * 0.8 ? 'warning' : undefined}
/>;
```

### Code and identifiers

`InlineCode` is for an id or a command inside a sentence, `CopyableValue` for one that people take
somewhere else, such as a base URL in a `Fact`. `CodeBlock` shows a multi-line value
(a config, a command) with a copy button; `language` is only a label, there is no highlighting.

```tsx
import { CodeBlock } from '@oakestra/ui';

<CodeBlock title="Install" language="sh" code="oak addon install my-addon" />;
```

### Logs

`LogViewer` shows the text output of a process. Pass the whole text on every refresh: it follows the
end until the reader scrolls up, and has buttons to wrap, copy and download.

```tsx
import { LogViewer } from '@oakestra/ui';

<LogViewer
  text={logs.data}
  label="Build log"
  updatedAt={logs.dataUpdatedAt}
  downloadAs="build.log"
/>;
```

### Chats

`MessageList` and `Composer` from `@oakestra/ui/chat` are the two halves of a chat. Put them below each
other in a flex column of limited height, such as the last child of a `<Page fill>`. How a message
looks is up to you. Here is one with a user bubble, a reasoning block and an answer that is streamed
with [`client.events()`](reference.md#calling-your-addons-backend):

```tsx
import { useAddonClient, describeError } from '@oakestra/dashboard-sdk';
import { cn, focusRingClassName } from '@oakestra/ui';
import { Composer, MessageList } from '@oakestra/ui/chat';
import { useState } from 'react';

interface Turn {
  id: string;
  question: string;
  reasoning: string;
  answer: string;
  error?: string;
}

export function Chat() {
  const client = useAddonClient();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [running, setRunning] = useState<AbortController | null>(null);

  const send = async (question: string) => {
    const id = crypto.randomUUID();
    const update = (change: (turn: Turn) => Partial<Turn>) =>
      setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...change(turn) } : turn)));
    const controller = new AbortController();
    setDraft('');
    setRunning(controller);
    setTurns((all) => [...all, { id, question, reasoning: '', answer: '' }]);
    try {
      const events = client.events<{ reasoning?: string; text?: string }>('/chat', {
        method: 'POST',
        body: { question },
        signal: controller.signal,
      });
      for await (const { data } of events) {
        update((turn) => ({
          reasoning: turn.reasoning + (data.reasoning ?? ''),
          answer: turn.answer + (data.text ?? ''),
        }));
      }
    } catch (error) {
      if (!controller.signal.aborted) update(() => ({ error: describeError(error) }));
    } finally {
      setRunning(null);
    }
  };

  return (
    <section aria-label="Assistant" className="ex:flex ex:flex-col ex:rounded-lg ex:border">
      <MessageList empty="Ask something about your services.">
        {turns.map((turn, index) => (
          <div key={turn.id} className="ex:flex ex:flex-col ex:gap-4">
            <p className="ex:max-w-[85%] ex:self-end ex:rounded-lg ex:bg-muted ex:px-3 ex:py-2 ex:whitespace-pre-wrap">
              <span className="ex:sr-only">You: </span>
              {turn.question}
            </p>
            <div aria-busy={running !== null && index === turns.length - 1}>
              {turn.reasoning ? (
                <details className="ex:text-muted-foreground">
                  <summary className={cn('ex:cursor-pointer ex:rounded-sm', focusRingClassName)}>
                    Reasoning
                  </summary>
                  <p className="ex:whitespace-pre-wrap">{turn.reasoning}</p>
                </details>
              ) : null}
              <p className="ex:whitespace-pre-wrap">{turn.answer}</p>
              {turn.error ? <p className="ex:text-destructive">{turn.error}</p> : null}
            </div>
          </div>
        ))}
      </MessageList>
      <div className="ex:p-4">
        <Composer
          value={draft}
          onValueChange={setDraft}
          onSend={(question) => void send(question)}
          onStop={() => running?.abort()}
          pending={running !== null}
        />
      </div>
    </section>
  );
}
```

- The list follows the end only while the reader is there. After they scroll up or open the
  reasoning, new text leaves the view alone and "Latest message" brings them back.
- `aria-busy` on the answer that is being written keeps a screen reader from reading every piece.
- `submitKey="mod+enter"` makes Enter a new line, for longer texts. `actions` holds controls next to
  the Send button, and `canSend` replaces the rule that a message needs text, for one that is only
  a file. `placeholder`, `maxLength`, `autoFocus` and `ref` go to the text box.

### Charts

`TimeSeriesChart` from `@oakestra/ui/chart` draws values over time. The chart library is only
downloaded when the first chart renders.

- `data` is one series of `{ timestamp, value }` points. For several lines with a legend pass
  `series` instead, a list of `{ key, label, data }`; they need not be sampled at the same times.
- A `value` of `null` is a gap in the line.
- `stacked` puts several `series` on top of each other, so the upper edge is the sum. A missing
  sample counts as 0 there, so give every series the same timestamps.
- `unit` is `percent`, `bytes`, `number` or a formatting function. `percent` starts at 0; `domain` sets
  the ends of the axis yourself.
- `label` is the accessible name, and `showLabel` also draws it.

`ChartCard` wraps a chart in a card and keeps one height for loading, empty and loaded, so the page
does not jump. The chart takes the height of the card.

```tsx
import { ChartCard, TimeSeriesChart } from '@oakestra/ui/chart';

<ChartCard
  title="CPU usage"
  description="Averaged over all workers."
  loading={usage.isPending}
  empty={usage.data?.length === 0}
  emptyLabel="No samples yet"
>
  <TimeSeriesChart label="CPU usage" unit="percent" data={usage.data ?? []} />
</ChartCard>;
```

For any other chart, build your own from the Recharts parts in `@oakestra/ui/chart-primitives` (see the
[reference](reference.md#oakestraui)). Take colours from the shared palette and never write a colour of
your own: `seriesColor(index)` is the CSS variable of the n-th series, `assignSeriesColors(keys)`
gives every key a colour whatever the order of the data, and `useChartColors()` returns concrete
colour strings for drawing code that cannot use `var()` (canvas), updated when the theme changes.

```tsx
import { seriesColor } from '@oakestra/ui/chart';

const config = {
  cpu: { label: 'CPU', color: seriesColor(0) },
  memory: { label: 'Memory', color: seriesColor(1) },
};
```

When a filter or a refetch changes which series there are, `useSeriesColors(keys, { other })` keeps
the colour of each one. `other` is the key of the series that sums up the rest, it is grey:

```tsx
import { TimeSeriesChart, useSeriesColors } from '@oakestra/ui/chart';

const colors = useSeriesColors(
  groups.map((group) => group.key),
  { other: 'other' },
);

<TimeSeriesChart
  label="Tokens per model"
  stacked
  series={groups.map((group) => ({ ...group, color: colors[group.key] }))}
/>;
```

## Looking like the dashboard

The look is neutral on purpose, so that abnormal things stand out. Follow these rules and your
pages will fit.

Do:

- Keep a screen in its normal state neutral: neutral text, hairline borders, at most `shadow-xs`.
- Use `primary` only for interactive elements: the main button, links, a selected tab.
- Use `warning` and `destructive` only for abnormal states: a failed run, a missing capacity.
- Pick radius by hierarchy: tags `rounded-sm`, controls and tooltips `rounded-md`, panels and
  floating surfaces (menus, popovers) `rounded-lg`, dialogs and sheets `rounded-xl`.
- Pick elevation by layer: a panel on the page has a hairline and `shadow-xs`, a floating surface
  `shadow-md`, a dialog or sheet `shadow-lg`. The components do this for you.
- Keep to the type scale: the page title comes from `Page`, a section or card title is
  `sectionTitleClassName` (16px semibold, what `PageSection` and `SectionCard` render), a group
  inside a section is `Subsection` (14px medium), body text is 14px and a note under a figure is
  `captionClassName`. Weight alone does not make a heading.
- Give anything clickable that you build yourself the shared focus ring (`focusRingClassName`, or
  `focusRingInsetClassName` inside a container that clips) and, for a row or tile,
  `rowHoverClassName`.
- Let things move the way the components do: colours over 150 ms, overlays and expanding parts
  over 200 ms, easing out. Reduced motion is switched off globally by the shell, so do not add
  `motion-reduce` classes of your own.
- Use semantic colour tokens only: `text-muted-foreground`, `bg-card`, `border`, `text-destructive`
  (with your prefix: `ex:text-muted-foreground`).
- Use `font-mono` (`ex:font-mono`) for real identifiers and machine values only.
- Put related stat tiles in a `StatGroup`.

Do not:

- Add gradients, tinted icon boxes or uppercase eyebrow labels.
- Colour a healthy value green. Healthy is the default and needs no colour.
- Use arbitrary colours (`ex:text-[#3b82f6]`, `ex:bg-blue-500`) or arbitrary font sizes
  (`ex:text-[13px]`). Use the theme's tokens and the standard text sizes.
- Build tables for collections. Use `DataList` with `Item`s or `Card`s.
- Pick a colour per page for a status. Map the state to a tone once.
- Import `@oakestra/ui` deeper than its root and the documented subpaths: other imports bypass the
  shared copy and break component contexts.

Most of this is checked for you. `@oakestra/ui/addon-theme.css` gives your classes no default
palette, no shadow above `xs` and no text above `2xl`; the build of `oakestraAddon()` and the lint
preset `@oakestra/eslint-config/addon` warn about palette colours, arbitrary colours and font
sizes, gradients, heavy shadows and `!important` in classes, and the preset also about literal
colours in `style`, `<h1>` outside `Page`, `fetch()` and `localStorage`. See
[styling](packaging.md#styling) and [linting](packaging.md#linting).

## Data

Components get data with TanStack Query. The SDK gives you a few hooks so that the conventions
cost nothing.

| Hook or helper       | What it does                                                                         |
| -------------------- | ------------------------------------------------------------------------------------ |
| `useAddonClient()`   | A typed client for your addon's own backend. It sends the user's token.              |
| `useAddonEvents()`   | Follows a server-sent event stream of that backend and reconnects.                   |
| `useAddonMutation()` | `useMutation` with one error toast, cache invalidation and a success toast built in. |
| `useAddonQueryKey()` | Builds query keys that start with your addon's name, so keys never collide.          |
| `usePreference()`    | A personal setting of the signed-in user, applied at once and kept in this browser.  |
| `useTabParam()`      | The active tab of one page, kept in the URL.                                         |

`useAddonClient()` has `get`, `post`, `put`, `patch` and `delete`. Give it a `schema` (any
Standard Schema such as a `zod` schema) and the answer is validated and typed. A failure is
an `ApiError` with a readable `message`, the backend's `code` and, for a validation answer,
`fieldErrors`. Write a path with an id as an array (`['pools', id]`), which encodes the id. More is in
[Calling your addon's backend](reference.md#calling-your-addons-backend).

```tsx
import { useAddonClient, useAddonMutation, useAddonQueryKey } from '@oakestra/dashboard-sdk';
import { Button, ConfirmDialog, Page, QueryState } from '@oakestra/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';

const poolsSchema = z.array(z.object({ id: z.string(), name: z.string() }));

export function PoolsPage() {
  const client = useAddonClient();
  const poolsKey = useAddonQueryKey()('pools');
  const [pending, setPending] = useState<string | null>(null);

  const pools = useQuery({
    queryKey: poolsKey,
    queryFn: ({ signal }) => client.get('/pools', { signal, schema: poolsSchema }),
  });

  const remove = useAddonMutation({
    mutationFn: (id: string, client) => client.delete(['pools', id]),
    errorMessage: 'Could not delete the pool',
    success: 'Pool deleted',
    invalidate: [poolsKey],
    // Closes whether it worked or not: a failure is already toasted.
    onSettled: () => setPending(null),
  });

  return (
    <Page title="Pools">
      <QueryState query={pools} skeleton="list" errorTitle="Could not load the pools">
        {(data) => (
          <ul>
            {data.map((pool) => (
              <li key={pool.id}>
                {pool.name}
                <Button variant="outline" onClick={() => setPending(pool.id)}>
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="Delete the pool?"
        description="Its clusters stay, only the grouping is removed."
        confirmLabel="Delete pool"
        destructive
        pending={remove.isPending}
        onConfirm={() => pending && remove.mutate(pending)}
      />
    </Page>
  );
}
```

Points about the mutation:

- `errorMessage` is required. It is the title of the error toast, and the error's own message
  becomes the description. Pass `false` when your component shows the error itself, as forms do,
  so that nothing is toasted twice.
- `invalidate` lists the narrowest key prefixes that changed. The mutation stays pending until the
  refetch is done, so a dialog that closes on success closes over fresh data.
- Never call `notify.error` in `onError` of a mutation that already has an `errorMessage`.

`usePreference(name, fallback)` returns `[value, setValue, reset]`, like `useState`, but the value
survives reloads and is scoped to the user and your addon. Use it for a view mode, a collapsed
panel or the last filter. It is not for settings other people or the backend depend on (those are
saved through a [form](forms.md)), and not for secrets.

```tsx
import { usePreference } from '@oakestra/dashboard-sdk';

const [layout, setLayout] = usePreference<'list' | 'grid'>('pools.layout', 'list');
```

`useTabParam(tabs)` keeps the active tab in the `?tab=` search param. The first id is the
default and leaves the URL clean; an id that no longer exists falls back to it.

```tsx
import { useTabParam } from '@oakestra/dashboard-sdk';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@oakestra/ui';

const [tab, setTab] = useTabParam(['overview', 'activity']);

<Tabs value={tab} onValueChange={setTab}>
  <TabsList>
    <TabsTrigger value="overview">Overview</TabsTrigger>
    <TabsTrigger value="activity">Activity</TabsTrigger>
  </TabsList>
  <TabsContent value="overview">...</TabsContent>
  <TabsContent value="activity">...</TabsContent>
</Tabs>;
```

Next: [Forms and settings](forms.md) for everything the user can edit, [Words](wording.md) for
what to write on buttons and in messages.
