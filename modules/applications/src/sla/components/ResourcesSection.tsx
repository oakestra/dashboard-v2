import { FormGrid, FormSection } from '@oakestra/ui';
import { SelectField, TextField } from '@oakestra/ui/form';
import { useFieldArray, useFormContext } from 'react-hook-form';

import type { ServiceFormValues } from '../model/schema';
import { Row, RowList } from './rows';

const PROTOCOLS = [
  { value: 'tcp', label: 'tcp' },
  { value: 'udp', label: 'udp' },
];

export function ResourcesSection() {
  const { control } = useFormContext<ServiceFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'ports' });
  return (
    <FormSection
      id="resources"
      title="Resources"
      description="What each instance needs from a node."
      layout="stack"
    >
      <FormGrid columns={3}>
        <TextField name="memory" label="Memory (MB)" inputMode="numeric" />
        <TextField name="vcpus" label="vCPUs" inputMode="numeric" />
        <TextField name="storage" label="Storage (MB)" inputMode="numeric" />
        <TextField name="vgpus" label="vGPUs" inputMode="numeric" />
        <TextField
          name="vram"
          label="VRAM per GPU (MiB)"
          inputMode="decimal"
          description="Free memory each GPU must have. Without a vGPU count it asks for one GPU."
        />
        <TextField name="vtpus" label="vTPUs" inputMode="numeric" />
        <TextField name="bandwidth_in" label="Bandwidth in (kbit/s)" inputMode="numeric" />
        <TextField name="bandwidth_out" label="Bandwidth out (kbit/s)" inputMode="numeric" />
      </FormGrid>
      <RowList
        legend="Port mappings (host : container)"
        addLabel="Add port mapping"
        onAdd={() => append({ host: '', container: '', protocol: 'tcp' })}
      >
        {fields.map((item, index) => {
          const n = index + 1;
          return (
            <Row
              key={item.id}
              label={`Port mapping ${n}`}
              removeLabel={`Remove port mapping ${n}`}
              onRemove={() => remove(index)}
            >
              <div className="w-28">
                <TextField
                  name={`ports.${index}.host`}
                  label={`Host port ${n}`}
                  hideLabel
                  inputMode="numeric"
                />
              </div>
              <span aria-hidden className="mt-2">
                :
              </span>
              <div className="w-28">
                <TextField
                  name={`ports.${index}.container`}
                  label={`Container port ${n}`}
                  hideLabel
                  inputMode="numeric"
                />
              </div>
              <div className="w-24">
                <SelectField
                  name={`ports.${index}.protocol`}
                  label={`Protocol ${n}`}
                  hideLabel
                  options={PROTOCOLS}
                />
              </div>
            </Row>
          );
        })}
      </RowList>
    </FormSection>
  );
}
