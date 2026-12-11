import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import {
  FormGrid,
  FormGridItem,
  FormLayout,
  FormSection,
  Input,
  OneTimeSecret,
  Page,
  SaveBar,
  SectionOutline,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingRow,
  StoredSecretInput,
  Switch,
  Textarea,
  type SecretChange,
} from '../../src';

interface Settings {
  jobs: string;
  perRepository: string;
  memory: string;
  interval: string;
  autoTriage: boolean;
  dryRun: boolean;
  model: string;
  timeout: string;
  steps: string;
  image: string;
  overrides: string;
}

const saved: Settings = {
  jobs: '2',
  perRepository: '1',
  memory: '2048',
  interval: '300',
  autoTriage: true,
  dryRun: false,
  model: 'default',
  timeout: '30',
  steps: '40',
  image: 'ghcr.io/oakestra/runner:1.4',
  overrides: '',
};

function SettingsExample({ readOnly = false }: { readOnly?: boolean }) {
  const [draft, setDraft] = useState(saved);
  const [secret, setSecret] = useState<SecretChange>({ action: 'keep' });
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const dirty = (key: keyof Settings) => draft[key] !== saved[key];
  const dirtyCount =
    (Object.keys(saved) as (keyof Settings)[]).filter(dirty).length +
    (secret.action === 'keep' ? 0 : 1);
  const jobsError = Number(draft.jobs) < 1 ? 'At least one job.' : undefined;
  const text = (key: keyof Settings, unit?: string) =>
    readOnly ? `${String(draft[key])}${unit ? ` ${unit}` : ''}` : undefined;

  return (
    <Page
      width="readable"
      title="Settings"
      description="How the assistant uses the cluster. Changes apply to jobs started after saving."
    >
      <form onSubmit={(event) => event.preventDefault()} noValidate className="flex flex-col gap-6">
        <FormLayout>
          <FormSection
            id="capacity"
            title="Capacity"
            description="How much of the cluster the assistant may use."
          >
            <SettingRow
              label="Jobs at the same time"
              description="More jobs finish sooner and use more memory."
              controlWidth="sm"
              error={jobsError}
              dirty={dirty('jobs')}
              onReset={() => set('jobs', '2')}
              resetLabel="Reset to default (2)"
              readOnlyValue={text('jobs', 'jobs')}
            >
              <Input
                type="number"
                value={draft.jobs}
                onChange={(event) => set('jobs', event.target.value)}
              />
            </SettingRow>
            <SettingRow
              label="Jobs per repository"
              controlWidth="sm"
              dirty={dirty('perRepository')}
              readOnlyValue={text('perRepository', 'jobs')}
            >
              <Input
                type="number"
                value={draft.perRepository}
                onChange={(event) => set('perRepository', event.target.value)}
              />
            </SettingRow>
            <SettingRow
              label="Memory per job"
              description="In megabytes."
              controlWidth="sm"
              dirty={dirty('memory')}
              readOnlyValue={text('memory', 'MB')}
            >
              <Input
                type="number"
                value={draft.memory}
                onChange={(event) => set('memory', event.target.value)}
              />
            </SettingRow>
          </FormSection>

          <FormSection id="polling" title="Polling and automatic jobs">
            <SettingRow
              label="Poll interval"
              description="Seconds between two checks for new issues."
              controlWidth="sm"
              dirty={dirty('interval')}
              readOnlyValue={text('interval', 'seconds')}
            >
              <Input
                type="number"
                value={draft.interval}
                onChange={(event) => set('interval', event.target.value)}
              />
            </SettingRow>
            <SettingRow
              label="Triage new issues"
              description="Labels and answers issues as they come in."
              dirty={dirty('autoTriage')}
              readOnlyValue={readOnly ? (draft.autoTriage ? 'On' : 'Off') : undefined}
            >
              <Switch
                checked={draft.autoTriage}
                onCheckedChange={(checked) => set('autoTriage', checked)}
              />
            </SettingRow>
            <SettingRow
              label="Dry run"
              description="Plans every change but applies none."
              dirty={dirty('dryRun')}
              readOnlyValue={readOnly ? (draft.dryRun ? 'On' : 'Off') : undefined}
            >
              <Switch
                checked={draft.dryRun}
                onCheckedChange={(checked) => set('dryRun', checked)}
              />
            </SettingRow>
            <SettingRow
              label="Language model server"
              controlWidth="md"
              dirty={dirty('model')}
              readOnlyValue={text('model')}
            >
              {(control) => (
                <Select value={draft.model} onValueChange={(value) => set('model', value)}>
                  <SelectTrigger {...control} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">The default server</SelectItem>
                    <SelectItem value="edge">Edge cluster</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </SettingRow>
          </FormSection>

          <FormSection id="limits" title="Limits per job" layout="stack">
            <FormGrid>
              <SettingRow label="Timeout (minutes)" control="below" dirty={dirty('timeout')}>
                <Input
                  type="number"
                  value={draft.timeout}
                  onChange={(event) => set('timeout', event.target.value)}
                />
              </SettingRow>
              <SettingRow label="Steps" control="below" dirty={dirty('steps')}>
                <Input
                  type="number"
                  value={draft.steps}
                  onChange={(event) => set('steps', event.target.value)}
                />
              </SettingRow>
            </FormGrid>
          </FormSection>

          <FormSection id="container" title="Job container">
            <SettingRow
              label="Image"
              control="below"
              dirty={dirty('image')}
              readOnlyValue={text('image')}
            >
              <Input
                className="font-mono"
                value={draft.image}
                onChange={(event) => set('image', event.target.value)}
              />
            </SettingRow>
            <SettingRow label="Registry token" controlWidth="lg">
              {(control) => (
                <StoredSecretInput
                  {...control}
                  stored
                  clearable
                  value={secret}
                  onValueChange={setSecret}
                />
              )}
            </SettingRow>
            <FormSection
              title="Advanced"
              collapsible
              summary={draft.overrides ? 'Customized' : 'Defaults'}
            >
              <SettingRow
                label="Images for single repositories"
                description="One line per repository: name=image."
                control="below"
                dirty={dirty('overrides')}
              >
                <Textarea
                  className="font-mono"
                  value={draft.overrides}
                  onChange={(event) => set('overrides', event.target.value)}
                />
              </SettingRow>
            </FormSection>
          </FormSection>
        </FormLayout>
        {readOnly ? null : (
          <SaveBar
            dirtyCount={dirtyCount}
            errorCount={jobsError ? 1 : 0}
            onDiscard={() => {
              setDraft(saved);
              setSecret({ action: 'keep' });
            }}
          />
        )}
      </form>
    </Page>
  );
}

const meta = {
  title: 'Forms/Settings page',
  component: SettingsExample,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof SettingsExample>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Draft, then save: rows show what changed, the bar counts the changes and offers to discard
 * them. Sections group the options, the outline appears from three sections on, and rarely used
 * options sit in a closed section that says what it holds. Set "Jobs at the same time" to 0 to
 * see an error.
 */
export const Default: Story = {};

/** People who may look but not change get the values as text and no save bar. */
export const ReadOnly: Story = { args: { readOnly: true } };

/** A new secret is shown exactly once. */
export const NewSecret: Story = {
  render: () => (
    <div className="max-w-form">
      <OneTimeSecret
        label="API key"
        value="oak_live_4f9c2a71d0e84b5c9a3e"
        downloadAs="api-key.txt"
      />
    </div>
  ),
};

function GridExample() {
  return (
    <div className="max-w-form">
      <FormSection id="limits" title="Limits per job" layout="stack">
        <FormGrid>
          <SettingRow label="Timeout (minutes)" control="below">
            <Input type="number" defaultValue="30" />
          </SettingRow>
          <SettingRow label="Steps" control="below">
            <Input type="number" defaultValue="40" />
          </SettingRow>
          <FormGridItem span="full">
            <SettingRow
              label="Notes"
              description="Shown to other admins. This row spans both columns."
              control="below"
            >
              <Textarea />
            </SettingRow>
          </FormGridItem>
        </FormGrid>
      </FormSection>
    </div>
  );
}

/** `FormGridItem span="full"` gives a field the whole row of a `FormGrid`. */
export const GridSpan: Story = { render: () => <GridExample /> };

function OutlineExample() {
  return (
    <FormLayout outline={false}>
      <SectionOutline minSections={2} />
      <FormSection id="capacity" title="Capacity">
        <SettingRow label="Jobs at the same time" controlWidth="sm">
          <Input type="number" defaultValue="2" />
        </SettingRow>
      </FormSection>
      <FormSection id="polling" title="Polling">
        <SettingRow label="Poll interval" description="Seconds." controlWidth="sm">
          <Input type="number" defaultValue="300" />
        </SettingRow>
      </FormSection>
    </FormLayout>
  );
}

/**
 * `FormLayout` shows the outline by itself from three sections on. Placed by hand, here with
 * `outline={false}` and a lower `minSections`, it links to the sections of the layout around it.
 */
export const Outline: Story = { render: () => <OutlineExample /> };
