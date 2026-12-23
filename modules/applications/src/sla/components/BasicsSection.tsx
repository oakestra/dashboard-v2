import { FormGrid, FormSection } from '@oakestra/ui';
import { CheckboxGroupField, SegmentedField, TextareaField, TextField } from '@oakestra/ui/form';
import { useWatch } from 'react-hook-form';

import { formatVirtualization } from '../../services/status';
import { ARCHITECTURES, VIRTUALIZATIONS, type ServiceFormValues } from '../model/schema';

const ARCHITECTURE_OPTIONS = ARCHITECTURES.map((arch) => ({ value: arch, label: arch }));

export function BasicsSection() {
  const virtualization = useWatch<ServiceFormValues, 'virtualization'>({ name: 'virtualization' });
  const known: readonly string[] = VIRTUALIZATIONS;
  // An imported runtime this form does not offer stays visible and selected.
  const runtimes = known.includes(virtualization) ? known : [...known, virtualization];
  return (
    <FormSection
      id="basics"
      title="Basics"
      description="What the service is and what it runs."
      layout="stack"
    >
      <FormGrid>
        <TextField name="name" label="Service name" placeholder="e.g. nginx" autoComplete="off" />
        <TextField
          name="namespace"
          label="Namespace"
          placeholder="default"
          description="Same as the application unless you change it."
          autoComplete="off"
        />
      </FormGrid>
      <SegmentedField
        name="virtualization"
        label="Runtime"
        options={runtimes.map((value) => ({ value, label: formatVirtualization(value) ?? value }))}
      />
      {virtualization === 'unikernel' ? (
        <CheckboxGroupField
          name="arch"
          label="Architecture"
          orientation="horizontal"
          options={ARCHITECTURE_OPTIONS}
        />
      ) : null}
      <TextField
        name="code"
        label="Image or code URL"
        placeholder="docker.io/library/nginx:latest"
        description="A container image, or the URL of the unikernel or VM image."
        autoComplete="off"
        mono
      />
      <TextareaField name="description" label="Description" rows={2} />
    </FormSection>
  );
}
