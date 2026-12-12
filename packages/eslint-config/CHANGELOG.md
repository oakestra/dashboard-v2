# @oakestra/eslint-config

## 0.1.1

### Patch Changes

- a146450: Shared page scaffold, form layer, topology graphs and addon guardrails.

  - `@oakestra/ui`: the page scaffold (`Page`, `QueryState`, `PageSection`, `PageMessage`, ...),
    `Item`, `MetaList`, `InspectorPanel`, `FactList` and the class recipes; the form layer in the new
    `@oakestra/ui/form` subpath (`useSchemaForm`, `SettingsForm`, `FormDialog`, bound fields); the
    `@oakestra/ui/flow` subpath with `FlowGraph`. Addon routes no longer have `fullWidth`: the page
    picks its width with `<Page width>`.
  - `@oakestra/dashboard-sdk`: `useAddonMutation`, `usePreference`, `useListParams`, `useTabParam`,
    `settings` on `defineAddon` and the class checks of `oakestraAddon()`; the test host gains
    `backend`, `preferences` and `contributions`.
  - `@oakestra/api`: `createJsonClient` for backends outside the system-manager spec, `fieldErrors`
    and `code` on `ApiError`, and the shared status and cluster helpers.
  - `@oakestra/eslint-config`: the convention rules (`no-inline-color`, `no-raw-fetch`,
    `no-direct-storage`, `no-raw-heading`) and the class rules shared with `oakestraAddon()`.

- Updated dependencies [a146450]
  - @oakestra/dashboard-sdk@0.1.1
