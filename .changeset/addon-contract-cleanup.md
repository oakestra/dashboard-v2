---
'@oakestra/api': minor
'@oakestra/dashboard-sdk': minor
'@oakestra/ui': minor
'@oakestra/eslint-config': minor
---

Addons are named at install time, props have the same names on every component, and the SDK adds event streams and helpers to test a whole addon. A build now records the SDK range it needs.

This release breaks addons built with 0.1.x. Follow the steps in order and run `pnpm typecheck` after step 5: it finds most of the rest.

**Migrating from 0.1.x**

1. **Packages.** Set all `@oakestra/*` packages to the new version, and `ui.sdk` in `marketplace-definition.json` to `^` plus it. The build fails when that range belongs to another breaking version.
2. **Name.** Delete `id` from `defineAddon({ ... })` and every `import { ADDON_ID } from 'virtual:oakestra-addon'`. The module is gone, because an addon can be installed under another name than the one it was built with (`local--flops`).
   - Query keys in components: `addonQueryKey(ADDON_ID, 'pools')` becomes `addonKey('pools')` with `const addonKey = useAddonQueryKey()`.
   - Query options that a command shares: a function of the name, `addonQueryKey(addonId, 'pools')`, called with `useAddonContext().addonId` or `ctx.addon.addonId`.
   - Tests: drop `addon: { addonId: ADDON_ID }`. The addon under test is `test-addon`.
3. **`tsconfig.json`.** Remove `"@oakestra/dashboard-sdk/vite/client"` from `compilerOptions.types`.
4. **Container.** Remove the `location = /remoteEntry.js` block from your nginx config, the entry file is now `remoteEntry-<hash>.js`. If your addon has a backend, take over the two `map` blocks and the `/api/` location of the `create-addon` template, so that encoded ids and WebSockets reach it.
5. **Renamed props of `@oakestra/ui`** (no aliases):

   | Component                           | Before                           | Now                           |
   | ----------------------------------- | -------------------------------- | ----------------------------- |
   | `Page`                              | `pending`                        | `loading`                     |
   | `Button`                            | `loading`                        | `pending`                     |
   | `QueryErrorAlert`                   | `retrying`                       | `pending`                     |
   | `CheckboxGroup`, `CollectionSearch` | `onChange`                       | `onValueChange`               |
   | `TabNav`, `OptionSelect`            | `aria-label`                     | `label`                       |
   | `FlowGraph`, `LocationMap`          | `ariaLabel`                      | `label`                       |
   | `TimeSeriesChart`                   | `title`, `showTitle`             | `label`, `showLabel`          |
   | `JsonViewer`                        | `maxHeightClassName`             | `maxHeight` (a CSS length)    |
   | `LinkListItem`                      | `leadingClassName`               | `leadingWidth` (a CSS length) |
   | `StatCard`                          | `tone="default"`                 | leave `tone` out              |
   | `DataList` `sortOptions`            | `{ id, label, value: (row) => }` | `{ value, label, sortValue }` |

   The types `FieldOption`, `CheckboxGroupOption` and `OptionSelectOption` are now `Option`; `FlowTone` and `MapLocationTone` are `StatusTone`.

6. **Charts.** Import `ChartContainer`, `ChartTooltip`, `LineChart`, `XAxis` and the other Recharts parts from `@oakestra/ui/chart-primitives`. `TimeSeriesChart`, `ChartCard` and the colour helpers stay in `@oakestra/ui/chart`.
7. **Buttons in hand-written forms.** `Button` is `type="button"` by default. Give the one that submits `type="submit"`, or use `SubmitButton`.
8. **`useAddonMutation`.** The second argument of `mutationFn` is the addon's client, no longer TanStack Query's context.
9. **CSS.** The build now also fails for rules without any class (`body`, `*`, a reset). Import only the three stylesheets of the template. List the class names of a library whose stylesheet you ship in `oakestraAddon({ allowedClasses: ['xterm', /^cm-/] })`.
10. **Lint.** Names that belong to the dashboard are errors: `useHostContext` and the contexts of the SDK, `toast`, `Toaster`, `Sidebar*`, `PageChromeProvider` and the map setters of ui. The message names the alternative. Tests import `createMemoryPreferenceStore` and `preferenceKey` from `@oakestra/dashboard-sdk/testing`.
11. **Tests.** What to expect when one fails:
    - A contribution that crashes now fails the test. Pass `onCrash: 'isolate'` in tests that check the crash itself.
    - `contributions` are validated, with paths relative to the addon as in `defineAddon`.
    - `TimeSeriesChart` is a `figure` named by its label, not an `img`, and its drawing loads later.
    - `Alert` has the role `alert` only for `destructive` and `warning`, and `status` for `success` and `info`.
    - The buttons of a stored secret are named after their field: "Replace Registry token".
    - A checkbox of `CheckboxGroup` is named by its label alone. The description is now its accessible description.
    - `createTestHost()` returns `sources`, `onCrash` and `crashes` instead of `contributions` and `contributionSource`.
12. **Test providers.** Remove `TooltipProvider` and `PageChromeProvider` around what you render: `Tooltip` works without a provider, and `renderInHost` and `renderAddon` provide the links and return `leaveGuard.active` for unsaved changes. If your Vitest config does not use `oakestraAddon()`, list `@oakestra/ui` and `@oakestra/dashboard-sdk` in `test.server.deps.inline` and `@oakestra/ui` in `resolve.dedupe`.
13. **Forms that ask before saving.** An `onSubmit` that asks, gets a no and returns has to move the question to `confirm: (values) => ({ title, description, confirmLabel }) | null` of `useSchemaForm`. A form whose `onSubmit` returns counts as saved, even when nothing was sent.
14. **`zod`.** `@oakestra/ui/form` needs `zod` 4. Add it to your dependencies if you use forms with another schema library.
15. **Add the smoke test.** `it('has a valid definition', () => checkAddon(addon))` finds misspelled fields and links to pages that do not exist.
16. **`@oakestra/api`, if you import it.** `summarizeStatuses` is replaced by `summarizeInstances(instances, clustersById(clusters))`, and `hasTransitionalInstance` by `serviceState(service)` with `isTransitionalStatus`. `createAddonsClient` returns a `JsonClient`, and the types `AddonsClient`, `AddonsRequest` and `AddonsResponse` are gone. The `status` of an installed addon may be `unknown`, with the backend's value in `rawStatus`.

Hosts other than the dashboard have to provide the new `HostContextValue.featurePath`.

**New**

- `@oakestra/dashboard-sdk`: `useAddonQueryKey`, `usePlatformPath` for links to built-in pages, `useAddonEvents` and `client.events()` for server-sent events, paths as arrays (`client.get(['pools', id])`), `sensitive` on `useAddonMutation`, a button in toasts (`action: { label, onClick }` of `useNotify()`, also returned from `success` of `useAddonMutation`), `visible` on nav items, `visible` and `disabledReason` on detail actions, `applicationQuery`, `serviceQuery`, `invalidateAfterDelete`, and the types of the platform's data.
- `@oakestra/dashboard-sdk/vite`: `backend` proxies the addon's backend in development, also below the dashboard's dev override. The manifest carries the SDK range of the build, which the dashboard checks before it runs any addon code.
- `@oakestra/dashboard-sdk/testing`: `checkAddon`, `renderAddon` and `eventStream`; async queries wait up to 10 seconds and tests up to 30.
- `@oakestra/ui`: `Combobox` (`@oakestra/ui/combobox`) and `ComboboxField`, `LogViewer`, `copyText`, several series, gaps and `domain` in `TimeSeriesChart`, `confirm` on `useSchemaForm`, `secretChangeSchema` for a `SecretField` with `stored`, `keepOnError` and `staleNotice` on `QueryState`, `dismissible` on `DialogContent`. The focus ring and the borders of checkboxes, radios and switches have more contrast.
- `@oakestra/api`: `serviceState`, `instanceState` and the placement helpers, `canOpenApplication`, `lastAdminBlock`, and `sessionAlive` on `ApiError`, which tells a refused request from an expired login.

**Changed**

- A failed refetch keeps the content of `QueryState` on screen, except for a 403 or, with `notFound`, a 404.
- A query with `meta.silent` is silent only if every mounted component that uses it says so.
- Lists keep their page when the data is fetched again, and go back to the first one when the sort changes.
- `Page fill` gives its last child the height left in the window, on phones too, and that child scrolls inside the page. A `min-height` class on it is respected. Workarounds such as a `max-h` calculated from the viewport or `contain-size` can go.
- A saved `SecretField` with `stored` goes back to `{ action: 'keep' }`, so the next save does not send the secret again. Without a stored value, emptying the input counts as unchanged.
- The form alert lists the server's field errors that no field on the page shows.
- `ApiError.fieldErrors` is also read from lists of `{ path | field | loc, message | msg }` in `errors`, `fieldErrors` and `details`. A 504 says that the backend took too long, not that it is unreachable.
- `TooltipProvider` waits 300 ms by default instead of 0.
- Unknown fields of a definition are type errors, and at runtime one warning lists all of them.
