import { useAddonClient, useAddonMutation, useAddonQueryKey } from '@oakestra/dashboard-sdk';
import { FormSection, Page, QueryState } from '@oakestra/ui';
import {
  PresetField,
  SettingsForm,
  SwitchField,
  TextField,
  useSchemaForm,
} from '@oakestra/ui/form';
import { useQuery } from '@tanstack/react-query';

import { settingsQuery, settingsSchema, type Settings } from '../queries';

// Admins only: the route declares `roles: ['Admin']`.
export default function SettingsPage() {
  const client = useAddonClient();
  // The shell and all addons share one QueryClient; this puts the addon's name into the key.
  const settingsKey = useAddonQueryKey()('settings');
  const settings = useQuery(settingsQuery(client, settingsKey));
  const save = useAddonMutation({
    mutationFn: (values: Settings, client) =>
      client.put('/settings', { body: values, schema: settingsSchema }),
    // The form shows a failure itself, on the field the backend named or above the sections.
    errorMessage: false,
    success: 'Settings saved',
    invalidate: [settingsKey],
  });

  return (
    <Page title="Settings" description="How __LABEL__ shows the clusters.">
      <QueryState
        query={settings}
        errorTitle="Could not load the settings"
        skeleton="form"
        // Without it a failed refetch can replace the form and lose unsaved changes.
        keepOnError
      >
        {(saved) => <SettingsBody saved={saved} save={save.mutateAsync} />}
      </QueryState>
    </Page>
  );
}

// Its own component so the form starts with the loaded values instead of empty ones.
function SettingsBody({
  saved,
  save,
}: {
  saved: Settings;
  save: (values: Settings) => Promise<Settings>;
}) {
  const form = useSchemaForm({ schema: settingsSchema, values: saved, onSubmit: save });

  return (
    <SettingsForm form={form} errorTitle="Could not save the settings">
      <FormSection id="display" title="Display">
        <PresetField
          name="refreshSeconds"
          label="Refresh interval"
          description="How often the cluster list asks for new figures."
          unit="seconds"
          presets={[
            { value: 10, label: '10 s' },
            { value: 30, label: '30 s' },
            { value: 60, label: '1 min' },
          ]}
        />
        <SwitchField
          name="highlightInactive"
          label="Highlight inactive clusters"
          description="Lists clusters that stopped reporting first."
        />
      </FormSection>
      <FormSection id="contact" title="Contact">
        <TextField
          name="contact"
          label="Operator contact"
          description="Shown to people who look for help with a cluster. Leave it empty for none."
        />
      </FormSection>
    </SettingsForm>
  );
}
