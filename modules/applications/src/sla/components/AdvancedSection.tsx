import { captionClassName, FormGrid, FormSection, JsonViewer } from '@oakestra/ui';
import { ListField, SwitchField, TextField } from '@oakestra/ui/form';
import { useWatch } from 'react-hook-form';

import type { ServiceFormValues } from '../model/schema';
import { count } from './rows';

const FIELDS = [
  'one_shot',
  'privileged',
  'state',
  'target_node',
  'sla_violation_strategy',
  'added_files',
  'extra',
] as const;

export function AdvancedSection() {
  const [oneShot, privileged, state, targetNode, strategy, addedFiles, extra] = useWatch<
    ServiceFormValues,
    typeof FIELDS
  >({ name: FIELDS });
  const kept = Object.keys(extra);
  const parts = [
    privileged ? 'privileged' : undefined,
    oneShot ? 'run once' : undefined,
    state ? 'state URL' : undefined,
    targetNode ? 'target node' : undefined,
    strategy ? 'violation strategy' : undefined,
    addedFiles.length > 0 ? count(addedFiles.length, 'file') : undefined,
    kept.length > 0 ? `keeps ${kept.join(', ')}` : undefined,
  ]
    .filter((part) => part !== undefined)
    .join(', ');
  return (
    <FormSection
      id="advanced"
      title="Advanced"
      description="Rarely needed options."
      layout="stack"
      collapsible
      defaultOpen={parts !== ''}
      summary={parts ? `${parts.charAt(0).toUpperCase()}${parts.slice(1)}` : 'Defaults'}
    >
      <div className="flex flex-wrap gap-x-8 gap-y-5">
        <SwitchField
          name="one_shot"
          label="Run once"
          description="Do not restart the service when it terminates."
        />
        <SwitchField
          name="privileged"
          label="Privileged"
          description="Grant additional containerd privileges."
        />
      </div>
      <FormGrid>
        <TextField name="state" label="State URL" description="File with the initial state." />
        <TextField name="target_node" label="Target node" />
        <TextField name="sla_violation_strategy" label="SLA violation strategy" />
      </FormGrid>
      <ListField name="added_files" label="Added files" itemLabel="file" mono />
      {kept.length > 0 ? (
        <div className="space-y-2">
          {/* Closed: a volume's configuration can hold credentials. */}
          <JsonViewer title={`Kept as is: ${kept.join(', ')}`} data={extra} defaultOpen={false} />
          <p className={captionClassName}>
            This form has no field for these. The service is created with them.
          </p>
        </div>
      ) : null}
    </FormSection>
  );
}
