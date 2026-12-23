import { servicesByApplicationQuery, useOakestraApi } from '@oakestra/dashboard-sdk';
import { Button, FormSection } from '@oakestra/ui';
import { SelectField, TextField } from '@oakestra/ui/form';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';

import {
  DEFAULT_CONVERGENCE_TIME,
  DEFAULT_RIGIDNESS,
  type ServiceFormValues,
} from '../model/schema';
import { count, RemoveButton, Row, RowList } from './rows';

interface Target {
  value: string;
  label: string;
}

const CONSTRAINT_TYPES = [
  { value: 'latency', label: 'Latency (ms)' },
  { value: 'bandwidth', label: 'Bandwidth (kbit/s)' },
];

function ConstraintType({ name }: { name: `connectivity.${number}.constraints.${number}.type` }) {
  const current = useWatch<ServiceFormValues, typeof name>({ name });
  // An imported type this form does not know stays visible.
  const options =
    !current || CONSTRAINT_TYPES.some((type) => type.value === current)
      ? CONSTRAINT_TYPES
      : [...CONSTRAINT_TYPES, { value: current, label: current }];
  return <SelectField name={name} label="Type" options={options} />;
}

function ConnectivityConstraints({ linkIndex }: { linkIndex: number }) {
  const { control } = useFormContext<ServiceFormValues>();
  const { fields, append, remove } = useFieldArray({
    control,
    name: `connectivity.${linkIndex}.constraints`,
  });
  return (
    <RowList
      legend="Constraints"
      addLabel="Add constraint"
      onAdd={() =>
        append({
          extra: {},
          type: 'latency',
          threshold: '',
          rigidness: DEFAULT_RIGIDNESS,
          convergence_time: DEFAULT_CONVERGENCE_TIME,
        })
      }
    >
      {fields.map((item, index) => {
        const prefix = `connectivity.${linkIndex}.constraints.${index}` as const;
        return (
          <Row
            key={item.id}
            label={`Connection constraint ${index + 1}`}
            removeLabel={`Remove connection constraint ${index + 1}`}
            onRemove={() => remove(index)}
            labelled
          >
            <div className="w-44">
              <ConstraintType name={`${prefix}.type`} />
            </div>
            <div className="w-32">
              <TextField name={`${prefix}.threshold`} label="Threshold" inputMode="decimal" />
            </div>
            <div className="w-28">
              <TextField name={`${prefix}.rigidness`} label="Rigidness" inputMode="decimal" />
            </div>
            <div className="w-36">
              <TextField
                name={`${prefix}.convergence_time`}
                label="Convergence (s)"
                inputMode="numeric"
              />
            </div>
          </Row>
        );
      })}
    </RowList>
  );
}

function LinkTarget({ index, targets }: { index: number; targets: Target[] }) {
  const current = useWatch<ServiceFormValues, `connectivity.${number}.target`>({
    name: `connectivity.${index}.target`,
  });
  // An imported target that is not (or no longer) in this application stays visible.
  const options =
    !current || targets.some((target) => target.value === current)
      ? targets
      : [...targets, { value: current, label: current }];
  return (
    <SelectField
      name={`connectivity.${index}.target`}
      label="Target service"
      placeholder="Select a service"
      options={options}
    />
  );
}

export function ConnectivitySection({ applicationId }: { applicationId: string }) {
  const api = useOakestraApi();
  const { control } = useFormContext<ServiceFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'connectivity' });
  const services = useQuery(servicesByApplicationQuery(api, applicationId));
  const targets: Target[] = (services.data ?? []).map((service) => ({
    value: service._id,
    label: `${service.microservice_name}.${service.microservice_namespace}`,
  }));

  return (
    <FormSection
      id="connectivity"
      title="Connectivity"
      description="Latency or bandwidth the service needs towards other services of this application."
      layout="stack"
      collapsible
      defaultOpen={fields.length > 0}
      summary={count(fields.length, 'connection')}
    >
      {fields.map((item, index) => (
        <FormSection
          key={item.id}
          title={`Connection ${index + 1}`}
          layout="stack"
          className="border-b pb-5"
          actions={
            <RemoveButton label={`Remove connection ${index + 1}`} onClick={() => remove(index)} />
          }
        >
          <LinkTarget index={index} targets={targets} />
          <ConnectivityConstraints linkIndex={index} />
        </FormSection>
      ))}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => append({ extra: {}, target: '', constraints: [] })}
        >
          <Plus aria-hidden /> Add connection
        </Button>
      </div>
    </FormSection>
  );
}
