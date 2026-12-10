import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { FormSection } from '../components/form-section';
import { PageChromeProvider } from '../components/page-chrome';
import {
  CheckboxGroupField,
  ChoiceField,
  NumberField,
  SecretField,
  SegmentedField,
  SelectField,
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
