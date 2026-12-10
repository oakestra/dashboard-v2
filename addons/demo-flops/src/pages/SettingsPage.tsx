import { useNotify } from '@oakestra/dashboard-sdk';
import { FormSection, Page } from '@oakestra/ui';
import {
  NumberField,
  PresetField,
  SelectField,
  SettingsForm,
  SwitchField,
  useSchemaForm,
} from '@oakestra/ui/form';
import { useState } from 'react';
import { z } from 'zod';

const settingsSchema = z.object({
  strategy: z.enum(['FedAvg', 'FedProx']),
  minLearners: z
    .number({ error: 'Enter a number.' })
    .int('Enter a whole number.')
    .min(1, 'A round needs at least one learner.'),
  roundTimeout: z.number({ error: 'Enter a number of minutes.' }).min(1, 'At least one minute.'),
  keepCheckpoints: z.boolean(),
});
type Settings = z.infer<typeof settingsSchema>;

const DEFAULTS: Settings = {
  strategy: 'FedAvg',
  minLearners: 2,
  roundTimeout: 30,
  keepCheckpoints: true,
};

// Admins only: the route declares `roles: ['Admin']`. A demo: the values live as long as the page.
export function SettingsPage() {
  const notify = useNotify();
  const [saved, setSaved] = useState(DEFAULTS);
  const form = useSchemaForm({
    schema: settingsSchema,
    values: saved,
    onSubmit: (values) => setSaved(values),
    onSaved: () => notify.success('Settings saved'),
  });

  return (
    <Page
      width="readable"
      title="Settings"
      description="Defaults for new federated learning projects."
    >
      <SettingsForm form={form} errorTitle="Could not save the settings">
        <FormSection id="aggregation" title="Aggregation">
          <SelectField
            name="strategy"
            label="Aggregation strategy"
            description="FedProx tolerates learners whose data differs a lot from the others."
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
          <PresetField
            name="roundTimeout"
            label="Round timeout"
            description="A round that takes longer is aggregated without the missing learners."
            unit="minutes"
            presets={[
              { value: 15, label: '15 min' },
              { value: 30, label: '30 min' },
              { value: 60, label: '1 hour' },
            ]}
          />
          <SwitchField
            name="keepCheckpoints"
            label="Keep a checkpoint per round"
            description="Lets a project resume from any round, at the cost of storage."
          />
        </FormSection>
      </SettingsForm>
    </Page>
  );
}
