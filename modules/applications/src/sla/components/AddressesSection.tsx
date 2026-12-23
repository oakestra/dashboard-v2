import { FormGrid, FormSection } from '@oakestra/ui';
import { TextField } from '@oakestra/ui/form';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';

import type { ServiceFormValues } from '../model/schema';
import { count, Row, RowList } from './rows';

export function AddressesSection() {
  const { control } = useFormContext<ServiceFormValues>();
  const { fields, append, remove } = useFieldArray({ control, name: 'addresses.instances' });
  const addresses = useWatch<ServiceFormValues, 'addresses'>({ name: 'addresses' });
  const roundRobin = [addresses.rr_ip, addresses.rr_ip_v6].filter(Boolean).join(', ');
  const closest = [addresses.closest_ip, addresses.closest_ip_v6].filter(Boolean).join(', ');
  const summary = [
    roundRobin ? `Round-robin ${roundRobin}` : undefined,
    closest ? `Closest ${closest}` : undefined,
    fields.length > 0 ? count(fields.length, 'instance range') : undefined,
  ]
    .filter((part) => part !== undefined)
    .join(', ');
  return (
    <FormSection
      id="addresses"
      title="Addresses"
      description="Optional fixed service IPs. Leave empty to let Oakestra allocate them."
      layout="stack"
      collapsible
      defaultOpen={summary !== ''}
      summary={summary || 'Allocated by Oakestra'}
    >
      <FormGrid>
        <TextField
          name="addresses.rr_ip"
          label="Round-robin IP (IPv4)"
          placeholder="10.30.0.1"
          mono
        />
        <TextField name="addresses.rr_ip_v6" label="Round-robin IP (IPv6)" mono />
        <TextField
          name="addresses.closest_ip"
          label="Closest IP (IPv4)"
          placeholder="10.30.1.1"
          mono
        />
        <TextField name="addresses.closest_ip_v6" label="Closest IP (IPv6)" mono />
      </FormGrid>
      <RowList
        legend="Per-instance addresses"
        addLabel="Add instance address"
        onAdd={() => append({ from: '', to: '', start: '' })}
      >
        {fields.map((item, index) => (
          <Row
            key={item.id}
            label={`Instance address ${index + 1}`}
            removeLabel={`Remove instance address ${index + 1}`}
            onRemove={() => remove(index)}
            labelled
          >
            {(['from', 'to', 'start'] as const).map((key) => (
              <div key={key} className="min-w-40 flex-1">
                <TextField
                  name={`addresses.instances.${index}.${key}`}
                  label={key === 'from' ? 'From' : key === 'to' ? 'To' : 'Start'}
                  mono
                />
              </div>
            ))}
          </Row>
        ))}
      </RowList>
    </FormSection>
  );
}
