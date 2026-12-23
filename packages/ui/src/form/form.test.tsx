import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { FormSection } from '../components/form-section';
import { PageChromeProvider } from '../components/page-chrome';
import {
  CheckboxGroupField,
  ChoiceField,
  ComboboxField,
  ListField,
  NumberField,
  PresetField,
  SecretField,
  SegmentedField,
  SelectField,
  SliderField,
  SwitchField,
  TextField,
} from './fields';
import { Form, FormDialog, SettingsForm } from './form';
import { useSchemaForm } from './schema-form';

const schema = z.object({
  name: z.string().min(1, 'Give it a name.'),
  jobs: z.number({ error: 'Enter a number.' }).min(1, 'At least one job.'),
  dryRun: z.boolean(),
  cluster: z.string(),
  image: z.string().min(1, 'An image is required.'),
});
type Values = z.infer<typeof schema>;

const saved: Values = { name: 'main', jobs: 2, dryRun: false, cluster: '', image: 'runner:1' };

function Settings({
  onSubmit = vi.fn(),
  onSaved,
  readOnly,
  values = saved,
}: {
  onSubmit?: (values: Values) => unknown;
  onSaved?: () => void;
  readOnly?: boolean;
  values?: Values;
}) {
  const form = useSchemaForm({ schema, values, onSubmit, onSaved });
  return (
    <SettingsForm form={form} readOnly={readOnly} errorTitle="Could not save the settings">
      <FormSection id="general" title="General">
        <TextField name="name" label="Name" />
        <NumberField name="jobs" label="Jobs" unit="jobs" resetTo={2} />
        <SwitchField name="dryRun" label="Dry run" />
        <SelectField
          name="cluster"
          label="Cluster"
          options={[{ value: 'munich', label: 'Munich' }]}
          emptyOption={{ label: 'Any cluster' }}
        />
      </FormSection>
      <FormSection id="advanced" title="Advanced" collapsible summary="Defaults">
        <TextField name="image" label="Image" mono />
      </FormSection>
    </SettingsForm>
  );
}

describe('SettingsForm', () => {
  it('counts changes, saves them and takes the saved values as the new baseline', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onSaved = vi.fn();
    render(<Settings onSubmit={onSubmit} onSaved={onSaved} />);

    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'edge');
    await user.click(screen.getByRole('switch', { name: 'Dry run' }));
    expect(screen.getByText('2 unsaved changes')).toBeInTheDocument();
    expect(screen.getAllByText('Unsaved')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(onSubmit).toHaveBeenCalledWith({ ...saved, name: 'edge', dryRun: true });
    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
    expect(screen.queryByText('Unsaved')).not.toBeInTheDocument();
  });

  it('follows refetched values but keeps what the user edited', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Settings />);
    await user.type(screen.getByLabelText('Name'), '2');
    rerender(<Settings values={{ ...saved, name: 'other', jobs: 5 }} />);
    await waitFor(() => expect(screen.getByLabelText('Jobs')).toHaveValue(5));
    expect(screen.getByLabelText('Name')).toHaveValue('main2');
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
  });

  it('discards the draft', async () => {
    const user = userEvent.setup();
    render(<Settings />);
    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'edge');
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.getByLabelText('Name')).toHaveValue('main');
    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
  });

  it('validates on submit, opens the closed section and focuses the first invalid field', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Settings onSubmit={onSubmit} values={{ ...saved, image: '' }} />);
    const advanced = screen.getByRole('button', { name: /Advanced/ });
    expect(advanced).toHaveAttribute('aria-expanded', 'false');

    // Typing does not validate before the first submit.
    await user.clear(screen.getByLabelText('Jobs'));
    expect(screen.queryByText('Enter a number.')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Jobs'), '0');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('At least one job.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(advanced).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('An image is required.')).toBeVisible();
    expect(screen.getByRole('button', { name: '2 fields need attention' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Jobs')).toHaveFocus());

    // From now on errors follow the input.
    await user.clear(screen.getByLabelText('Jobs'));
    await user.type(screen.getByLabelText('Jobs'), '3');
    await waitFor(() => expect(screen.queryByText('At least one job.')).not.toBeInTheDocument());
  });

  it('puts server field errors on their fields and the rest above the form', async () => {
    const user = userEvent.setup();
    const fieldFailure = Object.assign(new Error('Validation failed'), {
      fieldErrors: { name: ['Already taken.'] },
    });
    const onSubmit = vi.fn().mockRejectedValueOnce(fieldFailure);
    render(<Settings onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Name'), '2');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Already taken.')).toBeInTheDocument();
    expect(screen.queryByText('Could not save the settings')).not.toBeInTheDocument();
    // Still a draft: nothing was saved.
    expect(screen.getByText('1 field needs attention')).toBeInTheDocument();

    onSubmit.mockRejectedValueOnce(new Error('The backend is not reachable.'));
    await user.type(screen.getByLabelText('Name'), '3');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const alert = await screen.findByText('Could not save the settings');
    expect(alert.closest('[data-slot=form-alert]')).toHaveTextContent(
      'The backend is not reachable.',
    );
  });

  it('maps "none" in a select to an empty value and back', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Settings onSubmit={onSubmit} />);
    const trigger = screen.getByRole('combobox', { name: 'Cluster' });
    expect(trigger).toHaveTextContent('Any cluster');
    await user.click(trigger);
    await user.click(screen.getByRole('option', { name: 'Munich' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ ...saved, cluster: 'munich' }));
  });

  it('resets one value to its default', async () => {
    const user = userEvent.setup();
    render(<Settings values={{ ...saved, jobs: 8 }} />);
    await user.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(screen.getByLabelText('Jobs')).toHaveValue(2);
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset to default' })).not.toBeInTheDocument();
  });

  it('shows values as text and no way to save when read-only', () => {
    render(<Settings readOnly />);
    expect(screen.getByText('Only an administrator can change these settings.')).toBeVisible();
    expect(screen.getByText('2 jobs')).toBeInTheDocument();
    expect(screen.getByText('Any cluster')).toBeInTheDocument();
    expect(screen.getByText('Off')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  function pendingSave() {
    let finish = () => {};
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    return {
      onSubmit,
      finish: () =>
        act(async () => {
          finish();
          await Promise.resolve();
        }),
    };
  }

  it('cannot be edited while it saves and drops an edit that was not sent', async () => {
    const user = userEvent.setup();
    const { onSubmit, finish } = pendingSave();
    const { container } = render(<Settings onSubmit={onSubmit} />);
    const name = screen.getByLabelText('Name');
    await user.type(name, '2');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ ...saved, name: 'main2' }));
    expect(container.querySelector('form')).toHaveAttribute('inert');
    // Screen readers skip everything inside the inert form, its save bar too.
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Saving...');
    expect(status.closest('[inert]')).toBeNull();
    // jsdom does not enforce `inert`, so this edit gets through. The sent value still wins.
    await user.type(name, '3');
    await finish();
    expect(container.querySelector('form')).not.toHaveAttribute('inert');
    expect(status).toBeEmptyDOMElement();
    expect(name).toHaveValue('main2');
    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
  });

  it('takes values refetched during the save as the baseline', async () => {
    const user = userEvent.setup();
    const { onSubmit, finish } = pendingSave();
    const { rerender } = render(<Settings onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Name'), '2  ');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    rerender(<Settings onSubmit={onSubmit} values={{ ...saved, name: 'main2' }} />);
    await finish();
    expect(screen.getByLabelText('Name')).toHaveValue('main2');
    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
  });

  it('gives the focus back that a running save took', async () => {
    const user = userEvent.setup();
    const { onSubmit, finish } = pendingSave();
    render(<Settings onSubmit={onSubmit} />);
    const name = screen.getByLabelText('Name');
    await user.type(name, '2{Enter}');
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    // What a browser does to the focus inside an inert form.
    act(() => name.blur());
    await finish();
    expect(name).toHaveFocus();
  });

  it('opens a section again when the next submit fails or the errors are asked for', async () => {
    const user = userEvent.setup();
    render(<Settings values={{ ...saved, image: '' }} />);
    const advanced = screen.getByRole('button', { name: /Advanced/ });
    await user.type(screen.getByLabelText('Name'), '2');
    const save = screen.getByRole('button', { name: 'Save changes' });
    await user.click(save);
    await waitFor(() => expect(screen.getByLabelText('Image')).toHaveFocus());

    await user.click(advanced);
    expect(advanced).toHaveAttribute('aria-expanded', 'false');
    await user.click(save);
    await waitFor(() => expect(advanced).toHaveAttribute('aria-expanded', 'true'));
    expect(screen.getByLabelText('Image')).toHaveFocus();

    await user.click(advanced);
    await user.click(screen.getByRole('button', { name: '1 field needs attention' }));
    expect(advanced).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Image')).toHaveFocus();
  });

  it('guards unsaved changes through the host', async () => {
    const user = userEvent.setup();
    const guard = vi.fn();
    function Guard({ when }: { when: boolean }) {
      guard(when);
      return null;
    }
    render(
      <PageChromeProvider UnsavedChangesGuard={Guard}>
        <Settings />
      </PageChromeProvider>,
    );
    expect(guard).toHaveBeenLastCalledWith(false);
    await user.type(screen.getByLabelText('Name'), '2');
    expect(guard).toHaveBeenLastCalledWith(true);
  });
});

describe('FormDialog', () => {
  const tokenSchema = z.object({
    name: z.string().min(1, 'Give it a name.'),
    token: z.string().min(1, 'A token is required.'),
  });

  function TokenDialog({
    onSubmit,
    onSaved,
  }: {
    onSubmit: (values: unknown) => unknown;
    onSaved?: (values: unknown, result: unknown) => void;
  }) {
    const [open, setOpen] = useState(true);
    const form = useSchemaForm({
      schema: tokenSchema,
      defaultValues: { name: '', token: '' },
      onSubmit,
      onSaved: (values, result) => {
        setOpen(false);
        onSaved?.(values, result);
      },
    });
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Connect another
        </button>
        <FormDialog
          open={open}
          onOpenChange={setOpen}
          form={form}
          title="Connect with a token"
          submitLabel="Connect"
          pendingLabel="Connecting..."
        >
          <TextField name="name" label="Name" />
          <SecretField name="token" label="Token" />
        </FormDialog>
      </>
    );
  }

  it('hands the save result on and starts the next one empty', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<TokenDialog onSubmit={() => Promise.resolve({ id: 7 })} onSaved={onSaved} />);
    await user.type(screen.getByLabelText('Name'), 'ci');
    await user.type(screen.getByLabelText('Token'), 'ghp_1');
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onSaved).toHaveBeenCalledWith({ name: 'ci', token: 'ghp_1' }, { id: 7 });

    await user.click(screen.getByRole('button', { name: 'Connect another' }));
    expect(await screen.findByLabelText('Name')).toHaveValue('');
    expect(screen.getByLabelText('Token')).toHaveValue('');
  });

  it('submits, shows field errors and closes after saving', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<TokenDialog onSubmit={onSubmit} />);
    const dialog = screen.getByRole('dialog', { name: 'Connect with a token' });

    await user.click(within(dialog).getByRole('button', { name: 'Connect' }));
    expect(await within(dialog).findByText('Give it a name.')).toBeInTheDocument();
    expect(within(dialog).getByText('A token is required.')).toBeInTheDocument();
    // The form moves focus to the first invalid field a frame later; typing before that lands
    // would be redirected mid-word.
    await waitFor(() => expect(within(dialog).getByLabelText('Name')).toHaveFocus());

    await user.type(within(dialog).getByLabelText('Name'), 'ci');
    await user.type(within(dialog).getByLabelText('Token'), 'ghp_1');
    await user.click(within(dialog).getByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onSubmit).toHaveBeenCalledWith({ name: 'ci', token: 'ghp_1' });
  });

  it('keeps its text while it closes', async () => {
    function EditDialog() {
      const [name, setName] = useState<string | null>('edge');
      const form = useSchemaForm({
        schema: tokenSchema,
        defaultValues: { name: '', token: '' },
        onSubmit: vi.fn(),
      });
      return (
        <FormDialog
          open={name !== null}
          onOpenChange={() => setName(null)}
          form={form}
          title={name ? `Edit ${name}` : 'New pool'}
        >
          {name ? <TextField name="name" label="Name" /> : null}
        </FormDialog>
      );
    }
    // Radix keeps closing content mounted only while an animation runs, which jsdom has none of.
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = real(element, pseudo);
      if (!element.matches('[data-slot=dialog-content]')) return style;
      return new Proxy(style, {
        get: (target, key) => {
          if (key === 'animationName') return element.getAttribute('data-state');
          const value: unknown = Reflect.get(target, key);
          return typeof value === 'function' ? (value.bind(target) as unknown) : value;
        },
      });
    });
    const user = userEvent.setup();
    render(<EditDialog />);
    const dialog = screen.getByRole('dialog', { name: 'Edit edge' });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(dialog).toHaveAttribute('data-state', 'closed');
    expect(dialog).toHaveTextContent('Edit edge');
    expect(within(dialog).getByLabelText('Name')).toBeInTheDocument();
  });

  it('survives Escape while there are edits, and Cancel drops them', async () => {
    const user = userEvent.setup();
    render(<TokenDialog onSubmit={vi.fn()} />);
    await user.type(screen.getByLabelText('Name'), 'ci');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('group fields and hidden labels', () => {
  const groupSchema = z.object({
    arch: z.array(z.string()).min(1, 'Pick one.'),
    mode: z.enum(['a', 'b']),
    plan: z.enum(['x', 'y']),
    host: z.string().min(1, 'Enter a host port.'),
  });
  type GroupValues = z.infer<typeof groupSchema>;

  function Groups({
    initial,
    onSubmit,
  }: {
    initial: GroupValues;
    onSubmit: (values: GroupValues) => unknown;
  }) {
    const form = useSchemaForm({ schema: groupSchema, defaultValues: initial, onSubmit });
    return (
      <Form form={form}>
        <CheckboxGroupField
          name="arch"
          label="Architecture"
          orientation="horizontal"
          options={[
            { value: 'amd64', label: 'amd64' },
            { value: 'arm64', label: 'arm64' },
          ]}
        />
        <SegmentedField
          name="mode"
          label="Mode"
          options={[
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B' },
          ]}
        />
        <ChoiceField
          name="plan"
          label="Plan"
          options={[
            { value: 'x', label: 'X' },
            { value: 'y', label: 'Y' },
          ]}
        />
        <TextField name="host" label="Host port 1" hideLabel />
        <button type="submit">Create</button>
      </Form>
    );
  }

  it('names groups after their label and keeps values that have no option', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <Groups
        initial={{ arch: ['riscv'], mode: 'a', plan: 'x', host: '80' }}
        onSubmit={onSubmit}
      />,
    );
    const group = screen.getByRole('group', { name: 'Architecture' });
    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Plan' })).toBeInTheDocument();

    await user.click(within(group).getByRole('checkbox', { name: 'arm64' }));
    await user.click(within(group).getByRole('checkbox', { name: 'amd64' }));
    await user.click(screen.getByRole('button', { name: 'Create' }));
    // Options in their own order, the unknown value kept behind them.
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ arch: ['amd64', 'arm64', 'riscv'] }),
      ),
    );
  });

  it('shows a group error and moves focus to its first option', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Groups initial={{ arch: [], mode: 'a', plan: 'x', host: '80' }} onSubmit={onSubmit} />);
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Pick one.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'amd64' })).toHaveFocus());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('reads a hidden label out without showing it', async () => {
    const user = userEvent.setup();
    render(
      <Groups initial={{ arch: ['amd64'], mode: 'a', plan: 'x', host: '' }} onSubmit={vi.fn()} />,
    );
    const input = screen.getByRole('textbox', { name: 'Host port 1' });
    expect(screen.getByText('Host port 1')).toHaveClass('sr-only');
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Enter a host port.')).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('errors inside a value', () => {
  const nestedSchema = z.object({
    args: z.array(z.string().min(1, 'Must not be empty.')).min(1, 'Add one.'),
    token: z.union([
      z.object({ action: z.literal('replace'), value: z.string() }),
      z.object({ action: z.literal('keep') }).refine(() => false, 'Expired, replace it.'),
    ]),
  });

  function Nested({ args, onSubmit = vi.fn() }: { args: string[]; onSubmit?: () => unknown }) {
    const form = useSchemaForm({
      schema: nestedSchema,
      defaultValues: { args, token: { action: 'replace', value: 'x' } },
      onSubmit,
    });
    return (
      <Form form={form} layout="row">
        <ListField name="args" label="Arguments" itemLabel="argument" />
        <SecretField name="token" label="Token" stored />
        <button type="submit">Save</button>
      </Form>
    );
  }

  it('shows the message at the entry it belongs to and focuses it', async () => {
    const user = userEvent.setup();
    render(<Nested args={['a']} />);
    await user.click(screen.getByRole('button', { name: 'Add argument' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const second = screen.getByRole('textbox', { name: 'argument 2' });
    await waitFor(() => expect(second).toHaveFocus());
    expect(second).toHaveAttribute('aria-invalid', 'true');
    expect(second).toHaveAccessibleDescription('Must not be empty.');
    expect(screen.getAllByText('Must not be empty.')).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: 'argument 1' })).not.toHaveAttribute('aria-invalid');

    await user.type(second, 'b');
    await waitFor(() => expect(second).not.toHaveAttribute('aria-invalid'));
  });

  it('puts a server error on the entry', async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(
        Object.assign(new Error('Invalid'), { fieldErrors: { 'args.1': 'Unknown flag.' } }),
      );
    render(<Nested args={['a', '--x']} onSubmit={onSubmit} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Unknown flag.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'argument 2' })).toBeInvalid();
  });

  it('focuses the button of a value that has no input', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Nested args={[]} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Add one.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add argument' })).toHaveFocus());
    unmount();

    render(<Nested args={['a']} />);
    await user.click(screen.getByRole('button', { name: 'Keep current Token' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Expired, replace it.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Replace Token' })).toHaveFocus(),
    );
  });
});

describe('optional fields', () => {
  function Optional() {
    const form = useSchemaForm({
      schema: z.object({ note: z.string(), name: z.string() }),
      defaultValues: { note: '', name: '' },
      onSubmit: vi.fn(),
    });
    return (
      <Form form={form}>
        <TextField name="note" label="Note" optional />
        <TextField name="name" label="Name" />
      </Form>
    );
  }

  it('marks an optional field in its label and leaves the others alone', () => {
    render(<Optional />);
    expect(screen.getByRole('textbox', { name: 'Note (optional)' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
  });
});

describe('PresetField', () => {
  const limitSchema = z.object({
    limit: z.number({ error: 'Enter an amount such as 500k.' }).min(1).nullable(),
  });
  const shorthand = (text: string) => {
    const match = /^([\d.]+)\s*([km]?)$/i.exec(text.replaceAll(',', '').trim());
    if (!match) return null;
    const scale = { '': 1, k: 1_000, m: 1_000_000 }[match[2]!.toLowerCase()] ?? 1;
    return Number(match[1]) * scale;
  };

  function Limit({
    limit = 1_000_000,
    onSubmit = vi.fn(),
    readOnly,
  }: {
    limit?: number | null;
    onSubmit?: (values: { limit: number | null }) => unknown;
    readOnly?: boolean;
  }) {
    const form = useSchemaForm({ schema: limitSchema, values: { limit }, onSubmit });
    return (
      <SettingsForm form={form} readOnly={readOnly}>
        <FormSection id="limits" title="Limits">
          <PresetField
            name="limit"
            label="Tokens per user"
            unit="tokens"
            presets={[
              { value: null, label: 'Unlimited' },
              { value: 100_000, label: '100K' },
              { value: 1_000_000, label: '1M' },
            ]}
            parse={shorthand}
            format={(value) => value.toLocaleString('en-US')}
          />
        </FormSection>
      </SettingsForm>
    );
  }

  const segment = (name: string) => screen.getByRole('radio', { name });
  const customInput = () =>
    screen.queryByRole('textbox', { name: 'Tokens per user: custom value' });

  it('marks the preset the value equals and saves another one on a click', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Limit onSubmit={onSubmit} />);
    expect(screen.getByRole('radiogroup', { name: 'Tokens per user' })).toBeInTheDocument();
    expect(segment('1M')).toBeChecked();
    expect(customInput()).not.toBeInTheDocument();

    await user.click(segment('Unlimited'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ limit: null }));
  });

  it('opens on Custom for a value that is no preset', () => {
    render(<Limit limit={2_500_000} />);
    expect(segment('Custom')).toBeChecked();
    expect(customInput()).toHaveValue('2,500,000');
  });

  it('starts Custom from the current number and keeps it open while typing passes a preset', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Limit onSubmit={onSubmit} />);
    await user.click(segment('Custom'));
    const input = customInput()!;
    expect(input).toHaveValue('1,000,000');
    expect(input).toHaveFocus();
    // Choosing Custom alone changes nothing.
    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, '100000');
    expect(segment('Custom')).toBeChecked();
    await user.clear(input);
    await user.type(input, '1.5m');
    await user.tab();
    expect(input).toHaveValue('1,500,000');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ limit: 1_500_000 }));
  });

  it('keeps the input while typing leads back to the saved preset', async () => {
    const user = userEvent.setup();
    render(<Limit />);
    await user.click(segment('Custom'));
    const input = customInput()!;
    await user.clear(input);
    await user.type(input, '10000000{Backspace}');
    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
    expect(customInput()).toBe(input);
    expect(input).toHaveFocus();
  });

  it.each(['lots', '77'])(
    'goes back to the preset when "%s" is reset to the default',
    async (typed) => {
      const user = userEvent.setup();
      function WithDefault() {
        const form = useSchemaForm({
          schema: limitSchema,
          values: { limit: 10 },
          onSubmit: vi.fn(),
        });
        return (
          <SettingsForm form={form}>
            <PresetField
              name="limit"
              label="Limit"
              resetTo={10}
              presets={[
                { value: 10, label: 'Ten' },
                { value: 20, label: 'Twenty' },
              ]}
            />
          </SettingsForm>
        );
      }
      render(<WithDefault />);
      await user.click(segment('Custom'));
      const input = screen.getByRole('textbox', { name: 'Limit: custom value' });
      await user.clear(input);
      await user.type(input, typed);
      await user.tab();
      await user.click(screen.getByRole('button', { name: /reset/i }));
      expect(segment('Ten')).toBeChecked();
      expect(input).not.toBeInTheDocument();
      expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
    },
  );

  it('reads commas as thousands separators only', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    function Plain() {
      const form = useSchemaForm({ schema: limitSchema, values: { limit: 7 }, onSubmit });
      return (
        <SettingsForm form={form}>
          <PresetField name="limit" label="Limit" presets={[{ value: 1, label: 'One' }]} />
        </SettingsForm>
      );
    }
    render(<Plain />);
    const input = screen.getByRole('textbox', { name: 'Limit: custom value' });
    for (const text of ['1,5', '0x10', '1e3']) {
      await user.clear(input);
      await user.type(input, text);
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText('Enter an amount such as 500k.')).toBeInTheDocument();
    }
    expect(onSubmit).not.toHaveBeenCalled();
    await user.clear(input);
    await user.type(input, '1,000.5');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ limit: 1000.5 }));
  });

  it('refuses an empty or unreadable custom value instead of saving a preset', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Limit limit={null} onSubmit={onSubmit} />);
    await user.click(segment('Custom'));
    const input = customInput()!;
    expect(input).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter an amount such as 500k.')).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');

    await user.type(input, 'lots');
    await user.tab();
    // Text that is no number stays, so it can be corrected.
    expect(input).toHaveValue('lots');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('goes back to the saved preset on Discard', async () => {
    const user = userEvent.setup();
    render(<Limit />);
    await user.click(segment('Custom'));
    await user.clear(customInput()!);
    await user.type(customInput()!, '42');
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(segment('1M')).toBeChecked());
    expect(customInput()).not.toBeInTheDocument();
  });

  it('reads as text for people who may not change it', () => {
    const { unmount } = render(<Limit readOnly />);
    expect(screen.getByText('1M')).toBeInTheDocument();
    unmount();
    render(<Limit limit={2_500_000} readOnly />);
    expect(screen.getByText('2,500,000 tokens')).toBeInTheDocument();
  });
});

describe('ComboboxField', () => {
  const PEOPLE = [
    { value: 'u1', label: 'Alice' },
    { value: 'u2', label: 'Bob' },
  ];

  function Owner({
    owner,
    onSubmit = vi.fn(),
    readOnly,
    options = PEOPLE,
  }: {
    owner: string;
    onSubmit?: () => unknown;
    readOnly?: boolean;
    options?: typeof PEOPLE;
  }) {
    const form = useSchemaForm({
      schema: z.object({ owner: z.string().min(1, 'Pick an owner.') }),
      values: { owner },
      onSubmit,
    });
    return (
      <SettingsForm form={form} readOnly={readOnly}>
        <FormSection id="access" title="Access">
          <ComboboxField
            name="owner"
            label="Owner"
            description="Who gets the alerts."
            options={options}
          />
        </FormSection>
      </SettingsForm>
    );
  }

  it('edits the form value by searching', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Owner owner="u1" onSubmit={onSubmit} />);
    const control = screen.getByRole('combobox', { name: 'Owner' });
    expect(control).toHaveTextContent('Alice');
    expect(control).toHaveAccessibleDescription('Who gets the alerts.');
    await user.click(control);
    await user.keyboard('bo{Enter}');
    expect(control).toHaveTextContent('Bob');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ owner: 'u2' }));
  });

  it('keeps an unknown value, and shows the error and takes the focus when it is missing', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Owner owner="u9" />);
    expect(screen.getByRole('combobox', { name: 'Owner' })).toHaveTextContent('u9');
    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
    unmount();

    render(<Owner owner="u1" options={[{ value: '', label: 'Nobody' }, ...PEOPLE]} />);
    const control = screen.getByRole('combobox', { name: 'Owner' });
    await user.click(control);
    await user.click(screen.getByRole('option', { name: 'Nobody' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Pick an owner.')).toBeInTheDocument();
    await waitFor(() => expect(control).toHaveFocus());
    expect(control).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the label as text in a read-only form', () => {
    render(<Owner owner="u2" readOnly />);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });
});

describe('SliderField with steps', () => {
  const STEPS = [512, 1024, 2048, 4096];
  const megabytes = (mb: number) => `${mb} MB`;

  function Memory({ memory, onSubmit = vi.fn() }: { memory: number; onSubmit?: () => unknown }) {
    const form = useSchemaForm({
      schema: z.object({ memory: z.number() }),
      values: { memory },
      onSubmit,
    });
    return (
      <SettingsForm form={form}>
        <FormSection id="capacity" title="Capacity">
          <SliderField name="memory" label="Memory" steps={STEPS} format={megabytes} />
        </FormSection>
      </SettingsForm>
    );
  }

  it('moves one step per key press and announces the value as text', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<Memory memory={1024} onSubmit={onSubmit} />);
    const thumb = screen.getByRole('slider', { name: 'Memory' });
    expect(thumb).toHaveAttribute('aria-valuetext', '1024 MB');
    thumb.focus();
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(thumb).toHaveAttribute('aria-valuetext', '4096 MB');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ memory: 4096 }));
  });

  it('ties its error to the thumb', async () => {
    const user = userEvent.setup();
    function Limited() {
      const form = useSchemaForm({
        schema: z.object({ memory: z.number().max(2048, 'Too much for this cluster.') }),
        values: { memory: 1024 },
        onSubmit: vi.fn(),
      });
      return (
        <SettingsForm form={form}>
          <FormSection id="capacity" title="Capacity">
            <SliderField name="memory" label="Memory" steps={STEPS} />
          </FormSection>
        </SettingsForm>
      );
    }
    render(<Limited />);
    const thumb = screen.getByRole('slider', { name: 'Memory' });
    thumb.focus();
    await user.keyboard('{End}');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(thumb).toHaveAttribute('aria-invalid', 'true'));
    expect(thumb).toHaveAccessibleDescription('Too much for this cluster.');
  });

  it('keeps a saved value that is no step until the thumb moves', async () => {
    const user = userEvent.setup();
    render(<Memory memory={1500} />);
    const thumb = screen.getByRole('slider', { name: 'Memory' });
    // Shown at the nearest step, announced as what is saved.
    expect(thumb).toHaveAttribute('aria-valuenow', '1');
    expect(thumb).toHaveAttribute('aria-valuetext', '1500 MB');
    expect(screen.getByText('No unsaved changes')).toBeInTheDocument();
    thumb.focus();
    await user.keyboard('{ArrowRight}');
    expect(thumb).toHaveAttribute('aria-valuetext', '2048 MB');
  });
});
