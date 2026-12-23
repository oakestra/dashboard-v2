---
'@oakestra/api': minor
'@oakestra/dashboard-sdk': minor
'@oakestra/ui': minor
'@oakestra/eslint-config': minor
---

Parts that several addons had built on their own: chat, load more, usage meters, setup steps, file and JSON fields.

**New in `@oakestra/ui`**

- `@oakestra/ui/chat` with `MessageList` and `Composer`.
- `DataList` and `DataTable`: `more` for a backend that pages ("Load more" instead of the pager), and `filtered` with `onClearFilters`, which shows "No results" instead of the empty state.
- `Meter` for usage against a limit. `Progress` takes a `tone`, is animated for `value={null}` and respects `max`.
- `StepList` and `Step` for a first setup.
- `CopyableValue` for an id or address with a copy button, and `OneTimeSecretDialog` for a secret that is shown once.
- `FileField`, `JsonField` and `parseJson` in `@oakestra/ui/form`.
- `Combobox` and `ComboboxField`: `group` and `keywords` on options, `allowCustom` for typed text, and the search also looks at the value.
- `TimeSeriesChart` takes `stacked` with several `series`. `useSeriesColors` keeps the colour of a series when a filter changes which ones are shown.
- `useNow`, `useDebouncedValue` and `textLinkClassName`.

**New in `@oakestra/dashboard-sdk`**

- `useListParams` returns `filtered` and `clearFilters()`, and `dataList` passes both to the list.
- `useAddonEvents` takes `lastEventId`, to load a history and follow it from there.
- `oakestraAddon()` warns when an addon loads more than 60 kB (before minification) on every dashboard page. Load pages with `lazy(() => import('./pages/JobsPage'))`.

**Changed**

- An inline `onValueChange` of `OptionSelect` with an `emptyOption` gets its parameter type.
- A field error with several lines shows each on its own line.

**Removed from `@oakestra/ui`**

- `Pagination` and its parts. Use `DataList` or `DataTable`.
- `AvatarBadge`, `AvatarGroup`, `AvatarGroupCount` and `FieldSeparator`.
- `SidebarInput` and `SidebarGroupAction`, which addons were not allowed to import.
