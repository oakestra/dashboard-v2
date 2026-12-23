# Words

Read this page before you write the labels, titles and messages of an addon. The dashboard uses
one plain voice, and the words are part of the design as much as the components are. The rules
are short. For the components that carry these words see [How a page is built](design.md) and
[Forms and settings](forms.md).

## Writing style

- Use sentence case everywhere: "Create pool", "Rounds per project", not "Create Pool". Proper
  names keep their capitals.
- No exclamation marks.
- Say what it is. Short sentences, the user's words, no jargon the user has not seen.
- "Addon" is one word, lowercase in running text: "the addon manager", "install an addon".
- Write three dots, not the ellipsis character, in progress labels: "Saving...".

## Buttons

A button says what it does, with a verb. When it makes something, it names the thing.

| Label        | When                                                                                  |
| ------------ | ------------------------------------------------------------------------------------- |
| Save changes | Saves an edit form or a settings page. This is the default of `SaveBar` and dialogs.  |
| Create pool  | Makes a new thing: verb plus the thing ("Add cluster", "Create pool").                |
| Discard      | Drops unsaved edits and puts the saved values back.                                   |
| Cancel       | Leaves a dialog or a create form without saving.                                      |
| Saving...    | The label while a save runs. Other actions: "Creating...", "Deleting...".             |
| Try again    | Repeats the same request or resets a failed part in place.                            |
| Reload page  | Only when a full browser reload is the fix, such as a script that failed to download. |
| Delete pool  | The confirm button of a deletion: verb plus the thing, like the title.                |

Rules behind the table:

- Discard and Cancel are different. Discard undoes edits on a page that stays. Cancel walks
  away from a dialog or a create form that has nothing saved yet.
- Use Try again, not Retry or Reload, for a request that failed. It stays where it is and asks
  again. "Reload page" is for the rare case where asking again cannot work.
- Name the thing in the title of a destructive dialog and again on its button, so the button
  still says what it does when it is the only thing someone reads:

  ```tsx
  <ConfirmDialog
    title="Delete the pool?"
    description="Its clusters stay, only the grouping is removed."
    confirmLabel="Delete pool"
    pendingLabel="Deleting..."
    destructive
    open={open}
    onOpenChange={setOpen}
    onConfirm={() => remove.mutate(pool.id)}
  />
  ```

  The title says "Delete the pool?", not "Are you sure?". The description says what happens
  and, when it is true, that it cannot be undone.

- The button that creates something has the same label and the same icon wherever it shows: in
  the page header and in the empty state.
- A button that cannot be used says why. Wrap it in `DisabledReason`, or give a menu item
  `disabledReason`; a native `title` does not show on a disabled control.
- Only the confirm button of a destructive dialog is red. What opens the dialog is a menu item or
  an outline button.
- Do not repeat the page in the button. "Add cluster" on a clusters page is fine, "Add a new
  cluster to the list of clusters" is not.

## Errors

An error has two parts, and each does one job:

- The title says what failed: "Could not save the settings", "Could not load the project",
  "Could not delete the pool". Start with "Could not" and name the thing, never "Error" or
  "Something went wrong".
- The description says why, in the backend's own words when they are readable: "The name is
  already taken." or "The pools backend took too long to answer." Components show the error's
  `message` for you, so the title is the only part you write. Do not append "Please try again later".

```tsx
<QueryState query={pools} errorTitle="Could not load the pools">
  ...
</QueryState>
```

Mutations take the same title as `errorMessage: 'Could not delete the pool'`, and forms as
`errorTitle="Could not save the settings"`.

Write the title in the active voice ("Could not load the pools", not "Pools could not be loaded").

A message next to a field says what to do, in a full sentence with a full stop: "Enter a number.",
"A round needs at least one learner.", "At least 30 seconds."

## Empty states

An empty state says what will appear here, and how to get the first one. It is neither an error
nor an apology.

- Title: what is missing, as a plain statement. "No pools yet".
- Description: what the thing is for, and the way to make one. "Pools group clusters that share a
  scheduling policy."
- Action: a button for the first one, when the user may create it: "Create pool".

An empty search result is a different state ("No results", "Nothing matches your search"), and `DataList`
shows it for you.

## Messages after an action

A toast names the thing first, then its name when there is one, then what happened: "Pool created",
"Pool edge-north deleted". While something is still running, say so: "Installing analytics".

## One name per thing

Pick one word for a thing and use it everywhere: in titles, crumbs, buttons, dialogs and toasts.
The dashboard's own words:

| Word       | Means                                                                         |
| ---------- | ----------------------------------------------------------------------------- |
| Instance 3 | One running copy of a service. Not "#3" in a title or a sentence.             |
| Node       | A machine of a cluster, in counts. "Worker" only next to the worker's own ID. |
| Runtime    | What runs the workload (docker, runc).                                        |
| Duplicate  | Making a copy of a service to change it. Not "Copy".                          |
| ID         | Capitalised in labels: "Copy worker ID".                                      |

## Status words

Show states in words people use, never the backend's constants. `RUNNING`, `NO_WORKER_CAPACITY`
and `partially_active` are not for display.

- Run the state through `humanizeState` ("No worker capacity"), or keep a small label table next to
  your tone map when a state needs a better word.
- Map the state to a tone once, with `createToneMap`, so the same word always has the same
  colour and shape. See [Status](design.md#status).
- A missing or unknown state reads "Unknown", which `humanizeState` already does.

```tsx
<StatusBadge tone={toneOf(pool.state)}>{humanizeState(pool.state)}</StatusBadge>
```

## Numbers, times and sizes

Do not format numbers by hand. The helpers give every addon the same wording, and show "-" for a
value that is missing, so a gap never reads "NaN" or "undefined":

| Helper                          | Result                                          |
| ------------------------------- | ----------------------------------------------- |
| `formatCount(1234)`             | 1.2K                                            |
| `formatBytes(1536)`             | 1.5 KB                                          |
| `formatPercent(42.5)`           | 42.5%                                           |
| `formatDuration(200000)`        | 3 min 20 s                                      |
| `plural(2, 'pool')`             | 2 pools                                         |
| `<RelativeTime value={date} />` | 5 minutes ago, with the exact time as a tooltip |

`formatPercent` takes a value that is already a percentage (`42.5`), not a ratio from 0 to 1.

Write a share of a total as "3/4", without spaces, and "3 of 4" only inside a sentence. Facts that
sit next to each other in one line go into a `MetaList`, which puts a dot between them; do not
separate them with hyphens, slashes or commas.

A sentence ends with a full stop, also in a description or a note. A title, a label, a placeholder
and a short fragment such as "No description" do not.

Name units in the label or the field, not in the value of a plain input: "Round timeout" with the
unit "minutes" after the input.

## A last check

Before you ship a page, read all its visible text once, aloud if you can. A title names a thing or
an outcome, a button is a verb, an error says what failed, and nothing shouts.
