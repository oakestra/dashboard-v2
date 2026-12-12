import { FormGrid, FormSection } from '@oakestra/ui';
import { ListField, SwitchField, TextField } from '@oakestra/ui/form';
import { useFormContext } from 'react-hook-form';

import type { ServiceFormValues } from '../model/schema';

export function AdvancedSection() {
  const { getValues } = useFormContext<ServiceFormValues>();
  const v = getValues();
  const hasValues =
    v.one_shot ||
    v.privileged ||
    v.state !== '' ||
    v.sla_violation_strategy !== '' ||
    v.target_node !== '' ||
    v.added_files.length > 0;
  return (
    <FormSection
      id="advanced"
      title="Advanced"
      description="Rarely needed options."
      layout="stack"
      collapsible
      defaultOpen={hasValues}
      summary={hasValues ? 'Customized' : 'Defaults'}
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
    </FormSection>
  );
}
