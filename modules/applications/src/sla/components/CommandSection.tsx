import { FormSection } from '@oakestra/ui';
import { ListField, SecretField, TextField } from '@oakestra/ui/form';
import { useFieldArray, useFormContext } from 'react-hook-form';

import type { ServiceFormValues } from '../model/schema';
import { Row, RowList } from './rows';

export function CommandSection() {
  const { control } = useFormContext<ServiceFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'environment' });
  return (
    <FormSection
      id="command"
      title="Command and environment"
      description="Overrides for the image's entrypoint and its environment."
      layout="stack"
    >
      <ListField name="cmd" label="Command" itemLabel="command part" placeholder="/bin/sh" mono />
      <ListField name="args" label="Arguments" itemLabel="argument" mono />
      <RowList
        legend="Environment variables"
        addLabel="Add variable"
        onAdd={() => append({ key: '', value: '', bare: false })}
      >
        {fields.map((item, index) => {
          const n = index + 1;
          return (
            <Row
              key={item.id}
              label={`Variable ${n}`}
              removeLabel={`Remove variable ${n}`}
              onRemove={() => remove(index)}
            >
              <div className="min-w-32 flex-1">
                <TextField
                  name={`environment.${index}.key`}
                  label={`Variable name ${n}`}
                  hideLabel
                  placeholder="NAME"
                  autoComplete="off"
                  mono
                />
              </div>
              {/* Duplicate prefills real values, which may be secrets: masked until revealed. */}
              <div className="min-w-48 flex-[2]">
                <SecretField
                  name={`environment.${index}.value`}
                  label={`Variable value ${n}`}
                  hideLabel
                  placeholder="value"
                />
              </div>
            </Row>
          );
        })}
      </RowList>
    </FormSection>
  );
}
