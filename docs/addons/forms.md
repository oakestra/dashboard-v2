# Forms and settings

Read this page when your addon lets users change something: a settings page, a "create" dialog, an
edit form. It explains the one way the dashboard saves edits, shows a settings page from the first
line to the last, and says how to keep a page with many options readable. The general building
blocks (page frame, loading, lists) are in [How a page is built](design.md); button labels and
error messages are in [Words](wording.md). The imports come from `@oakestra/ui` and from its
subpath `@oakestra/ui/form`, which holds everything that needs React Hook Form, so addons without
forms do not load it.

The samples are addon code. Tailwind classes would carry your prefix (`ex:`); these samples need
none, the form components bring their own layout.

## One save model

Every form in the dashboard saves the same way. Do the same in your addon, so nobody has to
learn how a page saves:

1. The user edits a **draft**. Nothing is sent while they type.
2. A bar at the bottom of the page shows how many changes are unsaved ("2 unsaved changes"),
   with **Discard** and **Save changes**. Both are off while there is nothing to save.
3. **Save changes** validates, sends everything in one request and makes the saved values the new
   starting point. The bar goes back to "No unsaved changes".
4. Leaving the page with unsaved changes asks first.

`useSchemaForm`, `SettingsForm` and `FormDialog` do all of this. You supply a schema, the saved
values and a function that saves.

There are three exceptions, and only these:

- **An immediate switch on one record in a list**, such as "Enabled" on a row. It saves when
  flipped, because it is the whole change: use a `Switch` and a mutation, not a form.
- **A personal preference**, such as a view mode or a collapsed panel. It applies at once and is
  kept in this browser with `usePreference` (see [Data](design.md#data)). Never put it in a form
  next to settings that go to the server: two save models on one page make it unclear what "Save
  changes" will do.
- **An action**, such as rotate a key, connect an account or delete a record. It is a button
  with its own confirmation and never part of a draft. A button inside a settings page does not
  touch the draft and says what it does.

## A settings page, end to end

The pieces:

| Piece                           | What it is                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `useSchemaForm`                 | React Hook Form set up like every dashboard form: schema, saved values, save.    |
| `SettingsForm`                  | The form element, the failure alert, the section layout and the save bar.        |
| `FormSection`                   | A titled group of settings, framed as a card.                                    |
| `TextField`, `NumberField`, ... | Bound fields. Each is one row: label and help on the left, control on the right. |

This is a complete page. The route is declared in the addon definition, see
[Declaring the settings route](#declaring-the-settings-route).

```tsx
import { useAddonClient, useAddonMutation, useAddonQueryKey } from '@oakestra/dashboard-sdk';
import { FormSection, Page, QueryState } from '@oakestra/ui';
import {
  NumberField,
  SelectField,
  SettingsForm,
  SwitchField,
  useSchemaForm,
} from '@oakestra/ui/form';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';

const settingsSchema = z.object({
  strategy: z.enum(['FedAvg', 'FedProx']),
  minLearners: z
    .number({ error: 'Enter a number.' })
    .int('Enter a whole number.')
    .min(1, 'A round needs at least one learner.'),
  keepCheckpoints: z.boolean(),
});
type Settings = z.infer<typeof settingsSchema>;

const DEFAULTS: Settings = { strategy: 'FedAvg', minLearners: 2, keepCheckpoints: true };

export function SettingsPage() {
  const client = useAddonClient();
  const addonKey = useAddonQueryKey();
  const settings = useQuery({
    queryKey: addonKey('settings'),
    queryFn: ({ signal }) => client.get('/settings', { signal, schema: settingsSchema }),
  });

  return (
    <Page title="Settings" description="Defaults for new projects.">
      {/* Without keepOnError a failed refetch can replace the form and lose the edits. */}
      <QueryState
        query={settings}
        skeleton="form"
        errorTitle="Could not load the settings"
        keepOnError
      >
        {(saved) => <SettingsEditor saved={saved} />}
      </QueryState>
    </Page>
  );
}

function SettingsEditor({ saved }: { saved: Settings }) {
  const addonKey = useAddonQueryKey();
  const save = useAddonMutation({
    mutationFn: (values: Settings, client) => client.put('/settings', { body: values }),
    // The form shows the failure itself, so nothing is toasted as well.
    errorMessage: false,
    success: 'Settings saved',
    invalidate: [addonKey('settings')],
  });

  const form = useSchemaForm({
    schema: settingsSchema,
    values: saved,
    onSubmit: (values) => save.mutateAsync(values),
  });

  return (
    <SettingsForm form={form} errorTitle="Could not save the settings">
      <FormSection id="aggregation" title="Aggregation">
        <SelectField
          name="strategy"
          label="Aggregation strategy"
          description="FedProx tolerates learners whose data differs a lot."
          options={[
            { value: 'FedAvg', label: 'FedAvg' },
            { value: 'FedProx', label: 'FedProx' },
          ]}
        />
        <NumberField
          name="minLearners"
          label="Minimum learners per round"
          description="A round waits until this many learners reported."
          unit="learners"
          resetTo={DEFAULTS.minLearners}
          resetLabel={`Reset to default (${DEFAULTS.minLearners})`}
        />
      </FormSection>
      <FormSection id="rounds" title="Rounds">
        <SwitchField
          name="keepCheckpoints"
          label="Keep a checkpoint per round"
          description="Lets a project resume from any round, at the cost of storage."
        />
      </FormSection>
    </SettingsForm>
  );
}
```

`addons/demo-flops/src/pages/SettingsPage.tsx` is the same page against local state, and the
stories under `packages/ui/stories/forms/` show every field.

How it behaves:

- `values` is the saved state, usually query data. The form follows it when it changes (a
  refetch) but keeps what the user already edited. For a form that creates something there is
  nothing saved yet: pass `defaultValues` instead.
- `onSubmit` receives the validated output of the schema. It must return the promise of the save,
  so that the bar shows "Saving..." and the form knows when it is done. The form cannot be edited
  while a save runs. Afterwards the saved values are the new baseline: what the query returned, if it
  was fetched again before the promise settled (`invalidate` waits for that), otherwise what was sent.
- Give every `FormSection` a stable `id`. It is the anchor of the outline and of error focus.
- After a failed submit, collapsed sections that hold an error open, focus goes to the first invalid
  control, and the save bar says how many fields need attention.
- `NumberField` stores a number, or `null` while its input is empty, so a schema with
  `z.number({ error: 'Enter a number.' })` can say "required".

### Ask before saving

Some changes deserve a question first, such as letting agents change the deployment. Return it from
`confirm`, or `null` when the change needs none:

```tsx
const form = useSchemaForm({
  schema,
  values: saved,
  confirm: (values) =>
    values.writes && !saved.writes
      ? {
          title: 'Let agents change the deployment?',
          description: 'They can then deploy, scale and delete, starting with the next request.',
          confirmLabel: 'Allow changes',
        }
      : null,
  onSubmit: (values) => save.mutateAsync(values),
});
```

`confirm` gets the validated values. `SettingsForm`, `Form` and `FormDialog` render the dialog, also on
top of a dialog the form is in. Add `destructive: true` when the change deletes or stops something.
Confirming saves as usual. Declining sends nothing and keeps the edits, so the user can change them
or press **Discard**.

Do not ask from `onSubmit`. When it returns without an error the form counts as saved, so a declined
change would show as the saved value although nothing was sent.

### Which field to use

| Field                | Use it for                                                                        | Value                      |
| -------------------- | --------------------------------------------------------------------------------- | -------------------------- |
| `TextField`          | A short text: a name, a URL. `mono` for identifiers.                              | `string`                   |
| `TextareaField`      | Several lines: notes, a list written by hand. The control sits below the label.   | `string`                   |
| `NumberField`        | A number, with an optional `unit` after the input.                                | `number` or `null`         |
| `SelectField`        | One of a list of plain options. `emptyOption` adds "none" ("Any cluster").        | `string`                   |
| `ComboboxField`      | One of many, with a search: a user, a service.                                    | `string`                   |
| `SwitchField`        | On or off, taking effect on save: "Dry run".                                      | `boolean`                  |
| `CheckboxField`      | A yes that reads as agreement or a list of independent flags.                     | `boolean`                  |
| `ChoiceField`        | One of a few options that each need a sentence (radio buttons with descriptions). | `string`                   |
| `SegmentedField`     | Two to five short, exclusive choices: "Off", "Suggest", "Apply".                  | `string`                   |
| `PresetField`        | A number that is usually one of a few values, with "Custom" for any other.        | `number` or `null`         |
| `SliderField`        | A number in a range where the rough value matters, or one of a list of `steps`.   | `number`                   |
| `SecretField`        | A token or key. With `stored` it is write-only (see [Secrets](#secrets)).         | `string` or `SecretChange` |
| `PasswordField`      | The user's own password. Password managers may fill it.                           | `string`                   |
| `CheckboxGroupField` | Several of a few options.                                                         | `string[]`                 |
| `ListField`          | A list of strings, one input each: arguments, hosts.                              | `string[]`                 |
| `FileField`          | One file, by picker or drop: a key, a certificate (see [Files](#files)).          | `File` or `null`           |
| `JsonField`          | JSON written by hand, checked in the schema (see [JSON](#json)).                  | `string`                   |

All of them take `name` (a path, `router.timeout` for nested values), `label`, `description`,
`disabled`, and in the row layout `resetTo` and `resetLabel`. `resetTo` adds a button that puts a
value back, usually the default; it counts as an edit and is saved with the rest. Show it for
values that have a sensible default someone might want back.

In a form where most fields are required, mark the few that are not with `optional`: the label
then reads "Description (optional)". Do not mark the required ones.

Some details:

```tsx
<SelectField
  name="cluster"
  label="Cluster"
  description="Where jobs are placed."
  options={[
    { value: 'munich', label: 'Munich' },
    { value: 'garching', label: 'Garching' },
  ]}
  // Stored as '' by default, or as null with emptyValue={null}.
  emptyOption={{ label: 'Any cluster' }}
/>
<SliderField
  name="memory"
  label="Memory per job"
  min={256}
  max={8192}
  step={256}
  format={(value) => `${value} MB`}
/>
<ListField name="args" label="Arguments" itemLabel="argument" mono />
```

`ComboboxField` takes `options`, or `loadOptions` to search in your backend while the user types:

```tsx
<ComboboxField
  name="owner"
  label="Owner"
  loadOptions={async (query, signal) => {
    const users = await client.get('/users', { query: { q: query }, signal, schema: usersSchema });
    return users.map((user) => ({ value: user.id, label: user.name, description: user.email }));
  }}
  // The text for the saved id, which no search has found yet.
  valueLabel={saved.ownerName}
/>
```

A saved value without an option is kept and shown as it is. "None" is an option whose value is an
empty string.

An option can have a `group`, the heading it is listed under, and `keywords`, more words that find
it. With `allowCustom` the typed text is offered as a value too. Pass a function to refuse some
texts, it returns the reason:

```tsx
<ComboboxField
  name="repository"
  label="Repository"
  searchPlaceholder="Search or paste a clone URL"
  options={repositories.map((repo) => ({
    value: repo.cloneUrl,
    label: repo.name,
    group: repo.account,
  }))}
  allowCustom={(text) => (text.startsWith('https://') ? undefined : 'Enter an https:// URL.')}
/>
```

The reason only guides the typing. The schema still has to check the value.

With `steps`, `SliderField` offers a fixed list of values instead of a range. Each step gets the
same room on the track, so a scale that doubles (512 MB to 16 GB) stays usable, and a short label
under each step can be clicked. A saved value that is not a step shows at the nearest one and is
kept until the thumb moves.

```tsx
<SliderField
  name="memory"
  label="Memory per job"
  steps={[512, 1024, 2048, 4096, 8192, 16384]}
  format={(mb) => (mb < 1024 ? `${mb} MB` : `${mb / 1024} GB`)}
  // Short enough to sit under a step.
  tick={(mb) => (mb < 1024 ? `${mb}M` : `${mb / 1024}G`)}
/>
```

Which one for a number with usual values:

- Two to four usual values, any other allowed: `PresetField`.
- Five to about eight values on an ordered scale, and only those: `SliderField` with `steps`.
- Any number, no usual values: `NumberField`.

`PresetField` is for a number with a few usual values: a limit, a timeout, a memory size. The
usual values are segments, and the last segment, "Custom", opens an input for any other number.
Use it instead of a number input with shortcut buttons next to it: the active default is visible,
and the common case is one click.

```tsx
<PresetField
  name="limit"
  label="Tokens per user"
  unit="tokens"
  presets={[
    { value: null, label: 'Unlimited' },
    { value: 100_000, label: '100K' },
    { value: 1_000_000, label: '1M' },
  ]}
  // Optional: accept "1.5M" in the custom input, and write numbers with separators. By default
  // "1,000" is accepted and "1,5" is not.
  parse={parseTokens}
  format={(value) => value.toLocaleString('en-US')}
/>
```

- Give it two to four presets with short labels. With more, use a `SelectField` or a
  `NumberField`.
- A preset may have the value `null` for a state that is not a number ("Unlimited", "Automatic").
  The schema is then `z.number().nullable()`.
- A saved value that is no preset opens on Custom. Choosing Custom starts from the number on
  screen, so it changes nothing until the user types.
- While Custom is chosen and its input is empty or not a number, the value is `NaN`, which
  `z.number()` rejects. Say what to enter in the schema:
  `z.number({ error: 'Enter an amount such as 500k.' })`.

### Files

`FileField` takes one file, by picker or drop, and shows its name and size with a button to remove
it. An empty file, one above `maxBytes` and one that `accept` does not list are refused with a
message, and the file chosen before stays.

```tsx
const schema = z.object({
  key: z
    .file()
    .nullable()
    .transform((file, ctx) => {
      if (file) return file;
      ctx.addIssue('Choose the key file.');
      return z.NEVER;
    }),
});

<FileField name="key" label="Private key" accept=".pem,.key" maxBytes={64 * 1024} />;
```

Start the value at `null`. Leave out the `transform` when the file is optional. The limit only
saves the user a failed upload, your backend has to check the size as well.

The form holds the `File` itself, so read it when you save. For text that is one line:

```tsx
onSubmit: async ({ key }) => save.mutateAsync({ private_key: await key.text() }),
```

A file that is not text goes into a JSON body as base64:

```ts
function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // The result is a data URL, "data:<type>;base64,<data>".
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('The file could not be read.'));
    reader.readAsDataURL(file);
  });
}
```

If reading fails (the file was moved or deleted meanwhile), `onSubmit` rejects and the form shows
the failure like any other. Base64 adds a third to the size, so keep it for small files.

In a test, `userEvent.upload(screen.getByLabelText('Private key'), file)` chooses a file.

### JSON

`JsonField` is a monospaced text area whose value is the text as typed. Check it in the schema with
`parseJson`, which returns the value or an error with `message`, `line` and `column`. Use it instead
of `JSON.parse`: the browser's message quotes the input, which may hold a token, and often does not
say where the mistake is.

```tsx
import { JsonField, parseJson } from '@oakestra/ui/form';

const schema = z.object({
  config: z.string().transform((text, ctx) => {
    const parsed = parseJson(text);
    if (parsed.ok) return parsed.value;
    // "This is not valid JSON (line 3, column 7)."
    ctx.addIssue(parsed.error.message);
    return z.NEVER;
  }),
});

<JsonField name="config" label="Configuration" />;
```

Add `.pipe(configSchema)` to check the shape of the value too. When a message has several
lines, each shows on its own line.

### Read-only

Some users may look but not change. Pass `readOnly` to `SettingsForm`: the fields show their
values as text, the save bar is gone and a notice says why (`readOnlyNotice` changes the text).
Put the same `roles` on the route if nobody else may open the page at all; `readOnly` is for people
who may see the values and not edit them.

```tsx
import { usePermissions } from '@oakestra/dashboard-sdk';

const { hasRole } = usePermissions();

<SettingsForm form={form} readOnly={!hasRole('Admin')}>
  ...
</SettingsForm>;
```

## A page with many options

A settings page gets cluttered when every option sits at the same level. A few rules help:

- Group by what the user is trying to do, not by how the backend stores it. "Rounds",
  "Access" and "Notifications" are tasks. "General" and "Misc" are not.
- Keep a section to about seven rows. More than that is two sections.
- Show the default. A row says what happens when it is left alone, and `resetTo` puts the
  default back.
- Hide the rare behind a summary. Options most users never change go in a collapsed section:

  ```tsx
  <FormSection
    id="advanced"
    title="Advanced"
    collapsible
    summary={customized ? 'Customized' : 'Defaults'}
  >
    <ListField name="args" label="Arguments" itemLabel="argument" mono />
    <TextareaField name="notes" label="Notes" />
  </FormSection>
  ```

  `summary` is what the closed header says in a few words, so the user knows whether it is worth
  opening. The fields stay mounted while closed, so their values and validation keep working,
  and a section with an error opens by itself.

- Use one column of rows. Label and help on the left, control on the right. Do not put two
  settings side by side on a settings page. For a create form with short related fields,
  `FormGrid` puts two or three fields on a line (see
  [Dialog forms](#dialog-forms)).
- The outline appears by itself from three sections: a list of links beside the form on wide
  screens (a row of links above it on narrow ones), with a mark on sections that have errors.
  Pass `outline={false}` to `SettingsForm` to switch it off.
- Split into tabs only when the groups are unrelated. "General" and "Billing" may be two
  routed pages with `TabNav` (see [How a page is built](design.md#pages-that-share-a-header)),
  each with its own form and save bar. If a user might change a value on one tab and expect it to
  be saved with a value on another, keep one page.

Nest a `FormSection` inside another one for a sub-group, as the "Advanced" section above does
inside a bigger one: it drops its frame and stays out of the outline.

## Declaring the settings route

The settings page is one of your addon's routes. Declare it in the definition, too, so the shell
can lead people to it without knowing your navigation:

```tsx
import { defineAddon } from '@oakestra/dashboard-sdk';
import { lazy } from 'react';

const SettingsPage = lazy(() => import('./pages/SettingsPage'));

export default defineAddon({
  label: 'FLOps',
  routes: [
    // `roles` on the route is what keeps a typed URL out; `settings.roles` only hides links.
    { path: 'settings', crumb: 'Settings', roles: ['Admin'], Component: SettingsPage },
  ],
  settings: {
    path: 'settings',
    description: 'Defaults for new federated learning projects.',
    roles: ['Admin'],
  },
});
```

`path` is relative to the addon base path and may carry a query (`settings?tab=limits`). `label` defaults to the addon's `label`, `description` is
one sentence on what can be set, and `roles` limits who sees the links (empty or missing means
everyone). The shell uses the declaration in two places:

- the addon manager shows an **Open settings** link in the details of the installed addon,
- the command palette gets an entry named "<label> settings".

The dashboard's **Settings** page holds platform-wide settings only and does not list addons, so
add the page as a sub-item of your nav entry too, as in the example addon. See
[Addon settings](reference.md#addon-settings) in the reference.

## Create pages

A form with more than a handful of fields gets a page of its own (`<Page width="form">`):

- After saving, go to the new record with `navigate(path, { replace: true })`, so Back does not return
  to an empty form.
- **Cancel** goes back to where the user came from.
- Give the `QueryState` around it `keepOnError`, like on a settings page.

## Dialog forms

A create or edit form in a dialog is a `FormDialog`. It owns the title, the scrolling body, the
failure alert and the footer with **Cancel** and the submit button.

```tsx
import { Button, FormGrid } from '@oakestra/ui';
import { FormDialog, NumberField, SwitchField, TextField, useSchemaForm } from '@oakestra/ui/form';
import { useState } from 'react';
import { z } from 'zod';

const poolSchema = z.object({
  name: z.string().min(1, 'Give the pool a name.'),
  runners: z.number({ error: 'Enter a number.' }).min(1, 'At least one runner.'),
  memory: z.number({ error: 'Enter a number.' }).min(256, 'At least 256 MB.'),
  ephemeral: z.boolean(),
});

export function NewPoolButton({
  create,
}: {
  create: (pool: z.infer<typeof poolSchema>) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const form = useSchemaForm({
    schema: poolSchema,
    defaultValues: { name: '', runners: 2, memory: 2048, ephemeral: true },
    onSubmit: create,
    onSaved: () => setOpen(false),
  });

  return (
    <>
      <Button onClick={() => setOpen(true)}>New pool</Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        form={form}
        size="lg"
        title="New pool"
        description="A group of runners with the same size."
        submitLabel="Create pool"
        pendingLabel="Creating..."
        errorTitle="Could not create the pool"
      >
        <TextField name="name" label="Name" />
        <FormGrid>
          <NumberField name="runners" label="Runners" />
          <NumberField name="memory" label="Memory per runner" unit="MB" />
        </FormGrid>
        <SwitchField
          name="ephemeral"
          label="Start a fresh runner for every job"
          description="Slower to start, nothing leaks from one job to the next."
        />
      </FormDialog>
    </>
  );
}
```

- `size` is `sm`, `md` (default), `lg` or `xl`. Pick the smallest that fits the fields.
- In a dialog, bound fields are stacked: label above, control below. Related short fields go in a
  `FormGrid` (`columns` 1, 2 or 3).
- While there are edits, or a save is running, Escape and a click outside do not close the dialog,
  so nothing typed is lost by accident. **Cancel** always closes it (not while saving) and puts the
  form back to its starting values.
- The dialog keeps its text while it closes, so a title may come from the record whose removal closes
  it (`open={editing !== null}`, `title={`Edit ${editing?.name}`}`).
- Close the dialog in `onSaved`, which runs after a successful save. A failed save keeps the
  dialog open with the input intact.
- Set `submitLabel` to the action and the thing: "Create pool", "Add cluster". The default is
  "Save changes", which is right for editing.

The object `useSchemaForm` returns is new on every render. In an effect, depend on the methods you
call (`form.setError`, `form.setValue`, `form.reset`), which are stable, and never on `form`
itself: an effect that depends on `form` and sets an error would run again on every render.

## Server errors

The backend may refuse a save. The form handles both kinds of refusal, so you only have to throw.

- **An error for one field.** If the thrown error has `fieldErrors` (a map from field path to
  message or messages), each message is shown on its field and the form scrolls to it. The SDK's
  client (`useAddonClient()`) fills `fieldErrors` on its `ApiError` from the backend's validation
  answer, so a rejected `put` already arrives this way. A path to an entry of a list (`args.1`) lands
  on that entry. If the server names a field differently than the form, `mapServerField` on
  `useSchemaForm` renames it. It returns `undefined` for a path that no field stands for.
- **Any other failure.** An error without field errors is shown as an alert above the form, titled by
  `errorTitle` (say what failed: "Could not save the settings"). Field errors that no field on the
  page shows are listed there too, as "quota.memory: Exceeds the quota", five at most and then how
  many are left. The alert takes focus, and the draft stays.

To make that work, the mutation must not toast as well. Give it `errorMessage: false`, as in the
settings sample above, and call it from `onSubmit` with `mutateAsync` so the error reaches the
form:

```tsx
const form = useSchemaForm({
  schema,
  values: saved,
  onSubmit: (values) => save.mutateAsync(values), // rejects with the ApiError
});
```

If the backend says which field is wrong in some other way, a status or a code for example, throw an
error with `fieldErrors` yourself. Any `Error` with that property works:

```tsx
import { isApiError } from '@oakestra/dashboard-sdk';

const form = useSchemaForm({
  schema,
  defaultValues: { name: '' },
  onSubmit: async (values) => {
    try {
      return await create.mutateAsync(values);
    } catch (error) {
      if (isApiError(error) && error.status === 409) {
        throw Object.assign(new Error('The name is taken.'), {
          fieldErrors: { name: ['Another pool has this name.'] },
        });
      }
      throw error;
    }
  },
});
```

Do not guess the field from the text of a message. If the backend is yours, let it send the field.

## Secrets

Never render a stored secret: the backend should not send it back, and the page should not
pretend to know it. `SecretField` has two modes.

- **Without `stored`** it is a plain write-only input (masked, with a reveal toggle) for a new
  secret. The form value is a string.
- **With `stored`** the field can say what happens to a value the backend already holds. With
  `stored={true}` it shows "Stored" and offers **Replace** and, with `clearable`, **Remove**, instead
  of an empty box that leaves open whether empty means "keep" or "delete". With `stored={false}` it
  is an input. Either way the form value is a `SecretChange`: `{ action: 'keep' }`,
  `{ action: 'replace', value }` or `{ action: 'clear' }`. Only a field without the `stored` prop has a
  string. Start the value at `keep` and use `secretChangeSchema` in the schema:

```tsx
import { SecretField, secretChangeSchema } from '@oakestra/ui/form';

const schema = z.object({ url: z.string(), token: secretChangeSchema });

const form = useSchemaForm({
  schema,
  values: { url: saved.url, token: { action: 'keep' } },
  onSubmit: ({ url, token }) =>
    save.mutateAsync({
      url,
      // Left out, the backend keeps the token it has.
      ...(token.action === 'replace' ? { token: token.value } : {}),
      ...(token.action === 'clear' ? { token: null } : {}),
    }),
});

<SecretField name="token" label="Registry token" stored={saved.hasToken} clearable />;
```

How "keep" and "clear" look in the request is up to your backend. `secretChangeSchema` refuses an
empty replacement. After a successful save the value goes back to `keep`, so the next save does not
send the secret again. The read-only text of a secret is "Stored" or "Not set", never the value.

For a value the user must see once, such as a freshly created API key, follow the create dialog
with a `OneTimeSecretDialog` (from `@oakestra/ui`). Escape and a click beside it do not close it,
so the key is not lost by accident:

```tsx
function CreateKeyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [created, setCreated] = useState<CreatedKey | null>(null);
  const create = useAddonMutation({
    mutationFn: (values: KeyValues, client) =>
      client.post('/keys', { body: values, schema: createdKeySchema }),
    errorMessage: false,
    sensitive: true,
  });
  const form = useSchemaForm({
    schema: keySchema,
    defaultValues: { name: '' },
    onSubmit: (values) => create.mutateAsync(values),
    onSaved: (_, key) => setCreated(key),
  });
  return (
    <>
      <FormDialog
        open={open && created === null}
        onOpenChange={(next) => !next && onClose()}
        form={form}
        title="Create API key"
        submitLabel="Create key"
      >
        <TextField name="name" label="Name" />
      </FormDialog>
      <OneTimeSecretDialog
        open={open && created !== null}
        onClose={() => {
          setCreated(null);
          onClose();
        }}
        title={`API key ${created?.name} created`}
        description="Paste it into the client's configuration."
        label="API key"
        value={created?.secret ?? ''}
      />
    </>
  );
}
```

Instructions go in as `children`, below the secret. On a page, or in a dialog of your own with
`<DialogContent dismissible={false}>`, use `OneTimeSecret`. It shows the value with a copy button,
optionally a download (`downloadAs`), and the standard warning that it is shown only once.
`onSecured` fires after the user copied or downloaded it.

If the browser refuses to copy, the value is selected so that the keyboard shortcut works.

Keep that value in component state only. Do not put it in the query cache, in a preference or in
a URL. A mutation keeps its variables and its result in a shared cache for a while, so give every
mutation that sends or returns a secret `sensitive: true`, and take the result from `onSuccess` or
`mutateAsync`:

```tsx
const create = useAddonMutation({
  mutationFn: (name: string, client) => client.post('/keys', { body: { name }, schema: keySchema }),
  errorMessage: 'Could not create the key',
  sensitive: true,
  onSuccess: (created) => setCreated(created),
});
```

## Without React Hook Form

`useSchemaForm` and the bound fields are optional. The building blocks underneath work with plain
state, for pages with a handful of fields or forms whose state lives elsewhere. They come from
the root, so you do not load the form library:

- `SettingRow` is one row: `label`, `description`, `error` (or `invalid` when the control shows its own
  message), `control` (`end` or `below`),
  `controlWidth` (`auto`, `fit` for a group that may wrap, `sm`, `md`, `lg`), `dirty` (shows "Unsaved"), `onReset` with
  `resetLabel`, `readOnlyValue`, and the control as its child.
- `FormSection` and `FormLayout` frame the rows and add the outline, exactly as above.
- `SaveBar` is the bar: `dirtyCount`, `errorCount`, `onShowErrors`, `pending`, `onDiscard`,
  `cancel`, `submitLabel`, `pendingLabel`, `extraActions`.
- `SubmitButton` and `FormAlert` are the primary button with a pending state and the alert for a
  failure that belongs to the whole form. A plain `Button` does not submit a form unless you give it
  `type="submit"`.
- `UnsavedChangesGuard` asks before leaving while `when` is true. `SettingsForm` renders it for
  you; with plain state you place it yourself.

```tsx
import {
  FormAlert,
  FormLayout,
  FormSection,
  Input,
  Page,
  SaveBar,
  SettingRow,
  UnsavedChangesGuard,
} from '@oakestra/ui';
import { useState } from 'react';

export function PortPage({
  saved,
  save,
}: {
  saved: string;
  save: (port: string) => Promise<void>;
}) {
  const [port, setPort] = useState(saved);
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const dirty = port !== saved;

  return (
    <Page title="Settings">
      <form
        noValidate
        className="ex:flex ex:flex-col ex:gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          setPending(true);
          setError(undefined);
          save(port)
            .catch(setError)
            .finally(() => setPending(false));
        }}
      >
        {error === undefined ? null : (
          <FormAlert title="Could not save the settings" error={error} />
        )}
        <FormLayout>
          <FormSection id="network" title="Network">
            <SettingRow
              label="Port"
              description="The port the service listens on."
              controlWidth="sm"
              dirty={dirty}
              error={port === '' ? 'Enter a port.' : undefined}
            >
              <Input type="number" value={port} onChange={(event) => setPort(event.target.value)} />
            </SettingRow>
          </FormSection>
        </FormLayout>
        <SaveBar dirtyCount={dirty ? 1 : 0} pending={pending} onDiscard={() => setPort(saved)} />
      </form>
      <UnsavedChangesGuard when={dirty && !pending} />
    </Page>
  );
}
```

`packages/ui/stories/forms/Settings.stories.tsx` is a full page built this way. You count the
changes, validate and reset the draft yourself, which is the reason to prefer `useSchemaForm` as
soon as a form has more than a few fields.

Next: [Words](wording.md) for what to put on the buttons and in the errors above, and the
[reference](reference.md) for the SDK side.
