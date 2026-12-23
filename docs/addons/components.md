# Components

This page lists what `@oakestra/ui` offers, grouped by what you are trying to build, with one
line on when to reach for each piece. It is a catalogue, not a tutorial. How the pieces fit
together on a page is in [How a page is built](design.md), how a form saves is in
[Forms and settings](forms.md), and the words on buttons and in messages are in [Words](wording.md).
The exact props of every export are in the Storybook of the dashboard (`pnpm storybook`) and in the
API reports under `packages/ui/api-report/`.

## Prop names

The same thing has the same name on every component:

- A controlled value is `value` with `onValueChange`. `open`, `checked` and `pressed` keep the
  Radix handlers, and `DataTable` and `DataList` keep the TanStack names (`sorting`, `pagination`,
  `globalFilter`).
- `label` is the accessible name of a widget without a visible label.
- `loading` means the data is not there yet, `pending` means an action is running.
- Sizes are CSS lengths (`maxHeight="32rem"`), not class names.
- A status colour is `tone`, a `StatusTone`.
- A list of choices is a list of `Option`s.

The primitives taken from shadcn keep their upstream names.

Use what is here before you write your own. Addons built from the dashboard's components look like
part of it, inherit its accessibility and keep working when the theme changes.

## Where to import from

Import from the package root, `@oakestra/ui`, unless the entry says otherwise. A few parts pull in
large libraries, so they live in their own entries. Every entry is shared with the dashboard at
runtime, so using it costs your addon nothing extra:

| Entry                           | Holds                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `@oakestra/ui`                  | Everything not listed below.                                                     |
| `@oakestra/ui/form`             | The React Hook Form layer: `useSchemaForm`, `SettingsForm`, `FormDialog`, ...    |
| `@oakestra/ui/data-table`       | `DataList` and `DataTable` (TanStack Table).                                     |
| `@oakestra/ui/chart`            | `TimeSeriesChart` and `ChartCard`; the chart library loads with the first chart. |
| `@oakestra/ui/chart-primitives` | The parts for charts of your own design (Recharts).                              |
| `@oakestra/ui/combobox`         | `Combobox`, a drop-down with a search.                                           |
| `@oakestra/ui/chat`             | `MessageList` and `Composer`, the two halves of a chat.                          |
| `@oakestra/ui/map`              | The map building blocks (MapLibre GL).                                           |
| `@oakestra/ui/location-map`     | `LocationMap`, a ready-made map of places.                                       |
| `@oakestra/ui/flow`             | `FlowGraph`, a graph of nodes and edges (React Flow).                            |
| `@oakestra/ui/command`          | The command menu building blocks (cmdk).                                         |

Never import a file below these entries (`@oakestra/ui/components/button`): the dashboard would
not share it and the component would lose its context.

Types and `...Props` interfaces are exported next to their components and are not listed here.

## The page frame

Every page starts with `Page`. See [The page frame](design.md#the-page-frame) and
[Loading, errors and missing things](design.md#loading-errors-and-missing-things).

- `Page`: the root of a route component. It draws the header, keeps the spacing between sections,
  sets the width (`full` by default, `readable` or `form`) and names the browser tab.
- `PageHeader`: the header on its own, for a layout that owns the header of several pages. `Page`
  already contains one.
- `MetaList`: short facts on one wrapping line, separated by a middle dot, such as "4 services ·
  0/1 running". The `meta` of a page header is drawn with it, so pass the facts there as separate
  elements. `size="xs"` for the second line of a list item.
- `PageSection`: a titled part of a page without a frame, for content that draws its own (a list,
  a grid of cards).
- `Subsection`: a titled group inside a section or card, one heading level lower.
- `QueryState`: shows the loading skeleton, the error with a retry, the "no access" and the "not
  found" message for one or more queries, and your content once the data is there.
- `PageMessage`: the layout of a screen that has nothing to show but a message. The three
  following are built on it.
- `NotFoundState`: "this does not exist", with a way back.
- `ForbiddenState`: "you may not see this".
- `CrashState`: "something went wrong", for a failure that retrying does not fix.
- `BodySkeleton`: the placeholder for the content below a page header, in the shape of a list, a
  detail page, a form or cards.
- `SectionSkeleton`: the placeholder for the content of one card.
- `PageSkeleton`: the placeholder for a whole page, header included.
- `TabNav`, `TabNavLink`: tabs that are separate pages (each has its own URL) below one header. See
  [Pages that share a header](design.md#pages-that-share-a-header).
- `TabCount`: the count after a tab label, in `TabNavLink` and `TabsTrigger` alike, with
  `tone="warning"` for a marker that something behind the tab needs attention.
- `PageLink`: a link that navigates inside the dashboard without a page load.
- `useDocumentTitle`: names the browser tab. `Page` does it for you.
- `UnsavedChangesGuard`: asks before the page is left while `when` is true. The forms do it for you.

## Sections and layout

- `Stack`: children below each other with one of the standard gaps.
- `Inline`: children in a row that wraps, with the standard gaps.
- `CardGrid`: a responsive grid of cards that share a row height.
- `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter`:
  the plain card, when none of the section components below fits. Put buttons in `CardAction`.
- `SectionCard`: a titled card with actions on the right, for a section of a page.
- `WidgetFrame`: a `SectionCard` that fills its grid cell, for tiles on the overview page. It is
  `h-full`, so put it in a `CardGrid`, not directly in a page column.
- `StatCard`, `StatGroup`: a key figure, and a strip of related figures.
- `InspectorPanel`, `InspectorSection`: the details panel of a selected item, next to a graph or a
  list.
- `Separator`: a thin dividing line.
- `ScrollArea`, `ScrollBar`: a scrolling region with the dashboard's scroll bar.
- `Collapsible`, `CollapsibleTrigger`, `CollapsibleContent`: show and hide a block.
- `Accordion`, `AccordionItem`, `AccordionTrigger`, `AccordionContent`: several blocks of which
  one or more are open.
- `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`: views of one page, kept in state or a search
  parameter (`variant="segmented"` for a switch between a few views). For tabs that are routes use
  `TabNav`.
- `Skeleton`: a single placeholder block, for loading states of your own.

## Collections

See [Collections](design.md#collections).

- `DataList` (from `@oakestra/ui/data-table`): the list or card grid every collection page uses,
  with search, sorting, paging and a loading state. For a backend that pages, see
  [Loading more](design.md#loading-more).
- `DataTable`, `createDataTableColumnHelper` (from `@oakestra/ui/data-table`): a real table, for
  data that is compared column by column. It takes `more`, `filtered` and `onClearFilters` like
  `DataList`.
- `Item`, `ItemMedia`, `ItemContent`, `ItemTitle`, `ItemDescription`, `ItemActions`, `ItemHeader`,
  `ItemFooter`, `ItemGroup`, `ItemSeparator`: one row of a list. Use it inside `DataList`.
- `stretchedLinkClassName`: makes the main link of a row or card cover the whole row.
- `RowMenu`: the "more actions" menu of a row or of a page header.
- `RowMenuItem`: an entry of that menu that can say why it is disabled (`disabledReason`).
- `CollectionSearch`, `useSearchText`: a search box whose text lives in the URL, for a page
  without a `DataList`.
- `FilterChips`: one exclusive filter, such as a status, with "All" as the way back. See
  [Filtering by a category](design.md#filtering-by-a-category).
- `OptionSelect`: a drop-down built from a list of options, with an optional "none" choice.
- `Combobox` (from `@oakestra/ui/combobox`): a drop-down with a search, for one of many: a user, a
  service, a cluster. Pass `options`, or `loadOptions(query, signal)` to search in your backend.
  A value without an option stays selected and is shown as it is, or as `valueLabel`. For "none"
  add an option with an empty value. Its options also take a `group` (a heading) and `keywords`,
  and `allowCustom` accepts typed text that is not in the list.
- `LinkList`, `LinkListItem`: rows that are links, for "go to" lists, with an optional status or
  icon before the text, a second line and a status after it. `flush` drops the list's frame inside
  a `SectionCard` with `flush`.
- `Table`, `TableHeader`, `TableBody`, `TableFooter`, `TableRow`, `TableHead`, `TableCell`,
  `TableCaption`: the plain table markup, for a small static table. Reach for `DataList` first.
- `Avatar`, `AvatarImage`, `AvatarFallback`: a person's or an entity's picture, with initials as the
  fallback.

## Status

See [Status](design.md#status) and [Status words](wording.md#status-words).

- `StatusBadge`: a status label with a shape for every tone, so status never rests on color alone.
- `StatusDot`: the same marker without the label, for dense places.
- `staleSurfaceClassName`: the hatched surface of a last-known value, to reuse in your own cells.
- `createToneMap`: builds the one place that maps your backend's states onto tones, with a
  fallback for states you do not know yet.
- `humanizeState`: turns `NO_WORKER_CAPACITY` into "No worker capacity".
- `Badge`, `badgeVariants`: a small neutral label, such as a count or a version. Not for status.
- `SourceTag`: marks something as coming from an addon, with its name and version.
- `Progress`: a bar for work that is getting done. `value={null}` animates it while nobody knows
  how far the work is, and `tone` is for something abnormal.
- `Meter`: how much of a limit is used, with label and value above the bar. You set the `tone`,
  because every limit has its own point where it gets tight.
- `StepList`, `Step`: steps with a status, such as the first setup of an addon. See
  [First run](design.md#first-run).
- `PointerGauge`: a value against its normal range.
- `Alert`, `AlertTitle`, `AlertDescription`: a notice inside a page.

## Facts and numbers

See [Facts and numbers](design.md#facts-and-numbers).

- `FactList`, `Fact`: label and value pairs, for the details of one thing. `labelWidth` (`auto`,
  `sm`, `md`, `lg` or a CSS track) lines up the label column of several lists; a value may hold
  badges, code with a `CopyButton` or links.
- `RelativeTime`: "5 minutes ago", kept fresh, with the exact time as its title.
- `CodeBlock`: several lines of code or output, with a copy button.
- `InlineCode`: an identifier or a short value inside a sentence.
- `LogViewer`: the text output of a process, with follow, wrap, copy and download. Pass the whole
  text on every refresh. It follows the end until the reader scrolls up, and then keeps the lines
  in view where they are. Only the last 5,000 lines are drawn (`maxLines`).
- `JsonViewer`: a collapsible, copyable view of a JSON document.
- `CopyButton`: copies a value and says so.
- `CopyableValue`: an id, address or path on one line with a copy button, cut off where the room
  ends. `label` names the button: "Copy worker ID".
- `Kbd`: a key cap, for shortcut hints.
- `formatBytes`, `formatMegabytes`, `BYTES_PER_MB`: sizes as "1.5 GB".
- `formatPercent`: a share as "42.5%".
- `formatCount`: a large number as "1.2K".
- `formatDuration`: a length of time as "3 min 20 s".
- `formatAge`: how old something is as "5 min", without "ago".
- `formatRelativeTime`: a date as "5 minutes ago".
- `formatDate`, `formatDateTime`: "Nov 1, 2026", or with the time, in the viewer's locale.
- `parseLegacyDate`, `formatLegacyDate`: dates in the backend's older `dd/mm/yyyy` text format.
- `plural`: "1 service", "2 services".
- `initials`: the initials of a name, for an avatar.
- `downloadJson`, `downloadText`: save data as a file.
- `copyText`: puts text on the clipboard, also over plain HTTP, and returns whether it worked.

## Forms

How a form is built and saved is in [Forms and settings](forms.md). The layout parts work without
a form library and come from `@oakestra/ui`. The parts that bind to React Hook Form come from
`@oakestra/ui/form`.

Layout parts, from `@oakestra/ui`:

- `FormSection`: a titled group of settings, optionally collapsible.
- `SettingRow`: one setting with its label and help on the left and the control on the right.
- `FormGrid`, `FormGridItem`: fields with their labels on top, side by side where there is room.
- `FormLayout`, `SectionOutline`: the sections of a long form in one column, with links to jump
  between them.
- `SaveBar`: the bar that shows the unsaved changes and offers Discard and Save changes.
- `SubmitButton`: the primary button of a form, with a pending state.
- `FormAlert`: a failure that belongs to the whole form.
- `useFieldStatus`: lets a hand-built field tell its section that it holds an error.
- `SecretInput`: a masked input for a token or key of a workload.
- `PasswordInput`: a masked input for the user's own password.
- `StoredSecretInput`: a secret that can be replaced or removed but not read back.
- `OneTimeSecret`: a freshly created secret, shown once with a way to copy it.
- `OneTimeSecretDialog`: the dialog around it, for after a create dialog. Only its buttons close it.
- `Field`, `FieldGroup`, `FieldSet`, `FieldLegend`, `FieldContent`, `FieldLabel`, `FieldTitle`,
  `FieldDescription`, `FieldError`: the plain field layout, for forms you build without the bound
  fields.
- `Label`: a label for a control.
- `Input`, `Textarea`: the text controls.
- `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectGroup`, `SelectLabel`,
  `SelectItem`, `SelectSeparator`, `SelectScrollUpButton`, `SelectScrollDownButton`: a drop-down of
  plain options. `OptionSelect` is shorter when you have a list, `Combobox` better for a long one.
- `Checkbox`, `CheckboxGroup`: a yes or no, and a list of independent flags.
- `RadioGroup`, `RadioGroupItem`: one of a few options.
- `Switch`: an on and off setting.
- `Slider`: a number in a range.
- `StepSlider`: a slider over a fixed list of values, evenly spaced, with a label under each.
- `Toggle`, `toggleVariants`, `ToggleGroup`, `ToggleGroupItem`: a pressed state, and a set of
  exclusive or combinable choices as buttons.
- `Button`, `buttonVariants`: every button and button-like link. `pending` shows a spinner and
  disables the button while its action runs.

Bound parts, from `@oakestra/ui/form`:

- `useSchemaForm`: React Hook Form set up the dashboard's way: validation by schema, saved values
  as the starting point, a question before saving where one is needed, server errors on their fields.
- `Form`: the form element of a `useSchemaForm` form.
- `SettingsForm`: a settings page body with its sections, outline, failure alert and save bar.
- `FormDialog`: a create or edit form in a dialog.
- `FormSaveBar`: the save bar for a form you lay out yourself.
- `FormServerAlert`: the failure alert for a form you lay out yourself.
- `TextField`, `TextareaField`, `NumberField`: text and numbers.
- `SelectField`, `ChoiceField`, `SegmentedField`: one of several options, as a drop-down, as radio
  buttons with descriptions, or as a short segmented switch.
- `ComboboxField`: one of many options with a search, with the props of `Combobox`.
- `SwitchField`, `CheckboxField`, `CheckboxGroupField`: on or off, a yes, and several of a few
  options.
- `SliderField`: a number in a range, or with `steps` one of a fixed list of values.
- `PresetField`: a number with a few usual values as segments and "Custom" for any other.
- `ListField`: a list of strings with one input each.
- `SecretField`, `PasswordField`: secrets and the user's own password. `secretChangeSchema` is the
  schema of a `SecretField` with `stored`.
- `FileField`: one file, chosen or dropped, with a size limit. The value is a `File`.
- `JsonField`: JSON written by hand, as text.
- `parseJson`: parses such text for the schema and says in which line and column it is wrong.
- `countDirty`, `countErrors`, `focusFirstInvalid`: the helpers behind the save bar, for a form
  you assemble from the parts.

Every bound field takes `optional`, which adds a muted "(optional)" after its label. Set it by
hand, it is not read from the schema.

Controls that are built from a list (`OptionSelect`, `Combobox`, `CheckboxGroup`, `FilterChips` and
their bound fields) take the same `Option` type from `@oakestra/ui`: `value`, `label` and, where the
control has room for them, `description` and `disabled`.

## Chat

From `@oakestra/ui/chat`, see [Chats](design.md#chats). The messages themselves are yours.

- `MessageList`: the scrolling messages. It follows the end until the reader scrolls up, and then
  shows a button to the latest message.
- `Composer`: the message box, with a Send button that becomes Stop while an answer is written.

## Feedback and overlays

See [Errors](wording.md#errors) and [Buttons](wording.md#buttons) for the words.

- `QueryErrorAlert`: the inline error of one failed query, with a "Try again" button (`pending`
  shows it busy).
- `EmptyState`: what a list or section shows when it has nothing to show, with an action to start.
  `framed` draws a dashed frame where the list would be, `size="sm"` fits it into a card or chart.
- `ConfirmDialog`: a question before a destructive or irreversible action.
- `DisabledReason`: wraps a disabled button so a tooltip and screen readers say why it is
  disabled. In a menu use `RowMenuItem` instead.
- `Dialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`,
  `DialogBody`, `DialogFooter`, `DialogClose`, `DialogOverlay`, `DialogPortal`: a window above
  the page. `size` sets its width and `DialogBody` is the part that scrolls.
- `Sheet`, `SheetTrigger`, `SheetContent`, `SheetHeader`, `SheetTitle`, `SheetDescription`,
  `SheetBody`, `SheetFooter`, `SheetClose`: a panel that slides in from the side, for a quick look
  at a row that has no page of its own. `size` sets its width and `SheetBody` is the part that
  scrolls; `variant="flush"` puts it on the viewport edge, for navigation that slides in. When to
  use one, and when a page instead, is in [Opening one item](design.md#opening-one-item).
- `AlertDialog`, `AlertDialogTrigger`, `AlertDialogContent`, `AlertDialogHeader`,
  `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogFooter`, `AlertDialogAction`,
  `AlertDialogCancel`, `AlertDialogOverlay`, `AlertDialogPortal`: the base of `ConfirmDialog`,
  for a confirmation with a layout of its own.
- `Popover`, `PopoverTrigger`, `PopoverContent`, `PopoverAnchor`: a small floating panel.
- `Tooltip`, `TooltipTrigger`, `TooltipContent`, `TooltipProvider`: a short hint on hover and
  focus. It needs no `TooltipProvider`, the dashboard has one and in tests `Tooltip` brings its own.
- `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`,
  `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`,
  `DropdownMenuLabel`, `DropdownMenuSeparator`, `DropdownMenuShortcut`, `DropdownMenuGroup`,
  `DropdownMenuSub`, `DropdownMenuSubTrigger`, `DropdownMenuSubContent`, `DropdownMenuPortal`: a
  menu of actions.
- `toast`: shows a toast. In an addon use `useNotify()` from the SDK instead.
- `Command`, `CommandDialog`, `CommandInput`, `CommandList`, `CommandEmpty`, `CommandGroup`,
  `CommandItem`, `CommandSeparator`, `CommandShortcut` (from `@oakestra/ui/command`): a searchable
  list of choices. The dashboard's own command menu is built from it; contribute to that with
  `command.actions` and `command.sources` instead of building another.
- `Breadcrumb`, `BreadcrumbList`, `BreadcrumbItem`, `BreadcrumbLink`, `BreadcrumbPage`,
  `BreadcrumbSeparator`, `BreadcrumbEllipsis`: the dashboard draws the breadcrumbs from your route
  `crumb`s, so you rarely need these.

## Charts

See [Charts](design.md#charts). These come from `@oakestra/ui/chart`:

- `TimeSeriesChart`: a line or area chart of values over time, or a stack of areas, with units and
  an accessible name. Its drawing is loaded on first use, so in a test wait for what is inside the
  chart.
- `ChartCard`: a card around a chart with one height for loaded, loading and empty.
- `seriesColor`, `assignSeriesColors`, `CHART_COLOR_COUNT`: the color of a series by position or
  by name; `assignSeriesColors` gives the same name the same color whatever the data order.
- `useSeriesColors`: colors by name that stay while a filter or refetch changes the names, with a
  neutral one for "Other".
- `useChartColors`: the series colors as plain strings, for drawing on a canvas.

And these from `@oakestra/ui/chart-primitives`, for a chart that `TimeSeriesChart` does not cover:

- `ChartContainer`, `ChartStyle`: the frame of a custom chart, which supplies the colors.
- `ChartTooltip`, `ChartTooltipContent`, `ChartLegend`, `ChartLegendContent`: the tooltip and
  legend of a custom chart.
- `LineChart`, `Line`, `AreaChart`, `Area`, `BarChart`, `Bar`, `CartesianGrid`, `XAxis`, `YAxis`,
  `ReferenceLine`: the Recharts parts, re-exported so you never import Recharts yourself.

## Maps and graphs

- `LocationMap` (from `@oakestra/ui/location-map`): a map of places with labels, tones and links.
  It loads the map library only when it renders and shows a notice without WebGL.
- `LazyLocationMap` (from `@oakestra/ui/location-map`): the same map as a lazy component, for
  callers with their own `Suspense`.
- `toMapLocation` (from `@oakestra/ui/location-map`): builds a map entry from a name and a parsed
  location.
- `FlowGraph` (from `@oakestra/ui/flow`): a graph of nodes and edges laid out for you, with
  selection, a hover card and a details panel. The story "Dependencies" shows tasks that wait for
  each other.
- `LazyFlowGraph` (from `@oakestra/ui/flow`): the same graph as a lazy component.
- `Map`, `MapControls`, `MapMarker`, `MarkerContent`, `MarkerLabel`, `MarkerPopup`,
  `MarkerTooltip`, `MapPopup`, `MapGeoJSON`, `MapRoute`, `RouteMarker`, `RouteProgress`, `MapArc`,
  `MapClusterLayer`, `useMap` (from `@oakestra/ui/map`): the building blocks for a map of your own
  design, on MapLibre with light and dark basemaps. Prefer `LocationMap` when it is enough.

## Helpers

- `cn`: joins class names and resolves Tailwind conflicts. Remember your addon's prefix on every
  class.
- `useColorScheme`: the active theme, `light` or `dark`, for code that cannot use CSS variables.
- `useIsMobile`: whether the window is narrow.
- `useSearchText`: see [Collections](#collections).
- `useNow`: the current time, refreshed at an interval, for a running duration. `null` stops it. Use
  it in a small component of its own, because every tick renders it.
- `useDebouncedValue`: a value once it has stopped changing, for a request that depends on typing.

## Class recipes

A few class strings that the components share, for the rare element you build yourself. Compose
them with `cn()` so it looks like the rest. Like `stretchedLinkClassName`, they are unprefixed
classes that the dashboard's stylesheet already contains, so they work in an addon as they are.

- `focusRingClassName`: the keyboard focus ring of anything that is not a bordered input, such as
  a custom button, a tile or a link.
- `focusRingInsetClassName`: the same ring drawn inside the element, for rows and tiles in a
  container that clips.
- `rowHoverClassName`: the hover tint of a row or tile that can be clicked.
- `sectionTitleClassName`: the title of a section, card or panel you draw yourself.
- `overlayTitleClassName`: the title of a dialog or sheet you lay out yourself.
- `textLinkClassName`: a link or link-like button that stands on its own, underlined on hover.
- `captionClassName`: a short muted note under a section or figure.

## Dashboard shell parts

These are host only: the dashboard renders or configures them once, and an addon runs inside that
page.

- `Sidebar`, `SidebarProvider`, `SidebarInset`, `SidebarTrigger`, `SidebarRail`, `SidebarHeader`,
  `SidebarContent`, `SidebarFooter`, `SidebarSeparator`, `SidebarGroup`, `SidebarGroupLabel`,
  `SidebarGroupContent`, `SidebarMenu`, `SidebarMenuItem`, `SidebarMenuButton`, `SidebarMenuAction`,
  `SidebarMenuBadge`, `SidebarMenuSkeleton`, `SidebarMenuSub`, `SidebarMenuSubItem`,
  `SidebarMenuSubButton`, `useSidebar`: the sidebar. Your navigation entries come from `nav.items`,
  not from these.
- `Toaster`: draws the toasts. The dashboard has one, a second would show every toast twice.
- `PageChromeProvider`: gives the components the host's router, tab title and "leave without saving"
  prompt. In tests `renderInHost` and `renderAddon` provide it.
- `setMapWorkerUrl`, `setMapStyles`, `DEFAULT_MAP_STYLES`: map configuration, set once by the
  dashboard at startup.
