import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { z } from 'zod';

import { Button, FormGrid, FormSection, Page } from '../../src';
import {
  CheckboxField,
  CheckboxGroupField,
  ChoiceField,
  ComboboxField,
  Form,
  FormDialog,
  FormSaveBar,
  FormServerAlert,
  ListField,
  NumberField,
  PasswordField,
  PresetField,
  SecretField,
  SegmentedField,
  SelectField,
  SettingsForm,
  SliderField,
  SwitchField,
  TextField,
  TextareaField,
  secretChangeSchema,
  useSchemaForm,
} from '../../src/form';

const settingsSchema = z.object({
  jobs: z.number({ error: 'Enter a number.' }).min(1, 'At least one job.'),
  memory: z.number().min(256),
  interval: z.number({ error: 'Enter a number.' }).min(30, 'At least 30 seconds.'),
  timeout: z.number({ error: 'Enter the minutes.' }).min(1, 'At least one minute.').nullable(),
  triage: z.enum(['off', 'suggest', 'apply']),
  dryRun: z.boolean(),
  cluster: z.string(),
  owner: z.string(),
  auth: z.enum(['app', 'token']),
  token: secretChangeSchema,
  image: z.string().min(1, 'An image is required.'),
  platforms: z.array(z.string()).min(1, 'Pick at least one platform.'),
  args: z.array(z.string()),
  notes: z.string(),
});

const savedSettings: z.infer<typeof settingsSchema> = {
  jobs: 2,
  memory: 2048,
  interval: 300,
  timeout: 30,
  triage: 'suggest',
  dryRun: false,
  cluster: '',
  owner: 'u2',
  auth: 'app',
  token: { action: 'keep' },
  image: 'ghcr.io/oakestra/runner:1.4',
  platforms: ['amd64'],
  args: ['--verbose'],
  notes: '',
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface SettingsPageProps {
  readOnly?: boolean;
  /** The save is refused with this error. */
  error?: Error;
}

function SettingsPage({ readOnly = false, error }: SettingsPageProps) {
  const [saved, setSaved] = useState(savedSettings);
  const form = useSchemaForm({
    schema: settingsSchema,
    values: saved,
    confirm: (values) =>
      values.triage === 'apply' && saved.triage !== 'apply'
        ? {
            title: 'Let the runner set labels?',
            description: 'It then changes issues without asking, starting with the next poll.',
            confirmLabel: 'Allow labels',
          }
        : null,
    onSubmit: async (values) => {
      await wait(600);
      if (error) throw error;
      setSaved(values);
    },
  });
  return (
    <Page title="Settings" description="How the runner uses the cluster.">
      <SettingsForm form={form} readOnly={readOnly} errorTitle="Could not save the settings">
        <FormSection id="capacity" title="Capacity" description="What the runner may use.">
          <NumberField
            name="jobs"
            label="Jobs at the same time"
            description="More jobs finish sooner and use more memory."
            unit="jobs"
            resetTo={2}
            resetLabel="Reset to default (2)"
          />
          <SliderField
            name="memory"
            label="Memory per job"
            steps={[512, 1024, 2048, 4096, 8192, 16384]}
            format={(mb) => (mb < 1024 ? `${mb} MB` : `${mb / 1024} GB`)}
            tick={(mb) => (mb < 1024 ? `${mb}M` : `${mb / 1024}G`)}
          />
          <SelectField
            name="cluster"
            label="Cluster"
            description="Where jobs are placed."
            options={[
              { value: 'munich', label: 'Munich' },
              { value: 'garching', label: 'Garching' },
            ]}
            emptyOption={{ label: 'Any cluster' }}
          />
          <ComboboxField
            name="owner"
            label="Owner"
            description="Who hears about failed jobs."
            options={[
              { value: '', label: 'Nobody' },
              { value: 'u1', label: 'Alice Archer', description: 'Edge team' },
              { value: 'u2', label: 'Bob Baker', description: 'Cloud team' },
            ]}
          />
        </FormSection>
        <FormSection id="automation" title="Automation">
          <SegmentedField
            name="triage"
            label="Triage new issues"
            description="Suggest writes a comment, Apply also sets labels."
            options={[
              { value: 'off', label: 'Off' },
              { value: 'suggest', label: 'Suggest' },
              { value: 'apply', label: 'Apply' },
            ]}
          />
          <NumberField name="interval" label="Poll interval" unit="seconds" />
          <PresetField
            name="timeout"
            label="Job timeout"
            description="A job that runs longer is stopped."
            unit="min"
            presets={[
              { value: null, label: 'None' },
              { value: 10, label: '10 min' },
              { value: 30, label: '30 min' },
              { value: 60, label: '1 h' },
            ]}
          />
          <SwitchField
            name="dryRun"
            label="Dry run"
            description="Plans every change but applies none."
          />
        </FormSection>
        <FormSection id="access" title="Access">
          <ChoiceField
            name="auth"
            label="Sign in to GitHub with"
            options={[
              {
                value: 'app',
                label: 'A GitHub App',
                description: 'Recommended. Tokens are short-lived and scoped per repository.',
              },
              {
                value: 'token',
                label: 'A personal access token',
                description: 'Quick to set up, acts as one person.',
              },
            ]}
          />
          <SecretField name="token" label="Token" stored clearable />
        </FormSection>
        <FormSection id="container" title="Job container">
          <TextField name="image" label="Image" mono controlWidth="lg" />
          <CheckboxGroupField
            name="platforms"
            label="Platforms"
            description="Jobs only run on runners of these architectures."
            orientation="horizontal"
            options={[
              { value: 'amd64', label: 'amd64' },
              { value: 'arm64', label: 'arm64' },
            ]}
          />
          <FormSection title="Advanced" collapsible summary="Arguments and notes">
            <ListField name="args" label="Arguments" itemLabel="argument" mono />
            <TextareaField name="notes" label="Notes" description="Shown to other admins." />
          </FormSection>
        </FormSection>
      </SettingsForm>
    </Page>
  );
}

const meta = {
  title: 'Forms/SettingsForm',
  component: SettingsPage,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof SettingsPage>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * `useSchemaForm` + `SettingsForm` + bound fields: the whole settings page of an addon. Clear
 * "Image" and save to see a closed section stay reachable, or set jobs to 0. Setting "Triage new
 * issues" to Apply asks before it saves.
 */
export const Default: Story = {};

export const ReadOnly: Story = { args: { readOnly: true } };

/** A failure that belongs to no field is shown above the sections; the draft stays. */
export const SaveFails: Story = { args: { error: new Error('The backend did not answer (504).') } };

/** Field errors of the server that match no field are listed in the alert, the others sit on theirs. */
export const SaveRefused: Story = {
  args: {
    error: Object.assign(new Error('The settings are not valid.'), {
      fieldErrors: {
        jobs: ['The cluster has room for one job.'],
        'quota.memory': ['Exceeds the quota of the organization.'],
        region: ['Is required for this cluster.'],
      },
    }),
  },
};

const poolSchema = z.object({
  name: z.string().min(1, 'Give the pool a name.'),
  runners: z.number({ error: 'Enter a number.' }).min(1, 'At least one runner.'),
  memory: z.number({ error: 'Enter a number.' }).min(256, 'At least 256 MB.'),
  ephemeral: z.boolean(),
});

function PoolDialog() {
  const [open, setOpen] = useState(false);
  const form = useSchemaForm({
    schema: poolSchema,
    defaultValues: { name: '', runners: 2, memory: 2048, ephemeral: true },
    onSubmit: () => wait(600),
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

/** A dialog that is a form. With edits in it, Escape and a click outside do not close it. */
export const InDialog: Story = { render: () => <PoolDialog /> };

const accountSchema = z
  .object({
    username: z.string().min(1, 'Enter a username.'),
    password: z.string().min(8, 'At least 8 characters.'),
    terms: z.boolean().refine((accepted) => accepted, 'Accept the terms to continue.'),
  })
  .strict();

function AccountForm() {
  const form = useSchemaForm({
    schema: accountSchema,
    defaultValues: { username: '', password: '', terms: false },
    onSubmit: async () => {
      await wait(600);
      throw new Error('The username is taken.');
    },
  });
  return (
    <Page width="form" title="Create account">
      <Form form={form} guard={false} className="flex flex-col gap-5">
        <FormServerAlert title="Could not create the account" />
        <TextField name="username" label="Username" />
        <PasswordField name="password" label="Password" />
        <CheckboxField name="terms" label="I accept the terms of use" />
        <FormSaveBar mode="create" submitLabel="Create account" pendingLabel="Creating..." />
      </Form>
    </Page>
  );
}

/**
 * A page form without sections: `Form`, bound fields (`PasswordField` for the user's own password,
 * `CheckboxField`), `FormServerAlert` for a failure that belongs to no field and `FormSaveBar` in
 * `create` mode. Submit it empty for field errors, filled in to see the server error.
 */
export const CreateForm: Story = { render: () => <AccountForm /> };
